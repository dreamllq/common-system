import { createHash, randomBytes, randomUUID } from 'crypto';
import { verifyPassword } from 'src/common/password-hash';
import { loginAttemptFrom, LoginProtectionService } from '../login-protection/login-protection.service';
import { SYSTEM_CONSOLE, SystemService } from '../authz/system/system.service';
import { BadRequestException, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import type { CookieOptions, Request, Response } from 'express';
import Redis from 'ioredis';
import { User } from 'src/users/user.entity';
import { REDIS_CLIENT } from 'src/redis/redis.module';
import { AUTH_POLICY, type AccountKind, type AuthPolicy } from '../auth-policy';
import { AuditActions, SecurityAuditService, clientAddress } from '../audit/security-audit.service';
import { ACCESS_TOKEN_COOKIE, AUTH_MODE_HEADER, CSRF_COOKIE, REFRESH_TOKEN_COOKIE, requestCookie } from '../http';
import { IamSession, type AuthMode } from './iam-session.entity';
import { SessionStore, type StoredSession } from './session.store';

export interface RequestUser {
  id: string;
  sessionId: string;
  authMode: AuthMode;
  mustChangePassword?: boolean;
  authenticatedAt?: number;
  system?: string;
}

export interface IssuedTokens {
  access_token?: string;
  refresh_token?: string;
  expires_in: number;
}

export interface SessionContext {
  req?: Request;
  res?: Response;
  system?: string;
  forceCookie?: boolean;
}

export const AUTH_ERROR_CODES = {
  tokenInvalid: 11010,
  refreshRejected: 11011,
  accountDisabled: 11012,
  reauthFailed: 11026
} as const;

export const AUTH_ERROR_MESSAGES = {
  [AUTH_ERROR_CODES.tokenInvalid]: '登录已失效，请重新登录',
  [AUTH_ERROR_CODES.refreshRejected]: '刷新令牌无效或已过期',
  [AUTH_ERROR_CODES.accountDisabled]: '账号已停用',
  [AUTH_ERROR_CODES.reauthFailed]: '密码错误'
} as const;

const LOCK_ATTEMPTS = 10;
const LOCK_WAIT_MS = 150;
const USER_AGENT_LENGTH = 500;

@Injectable()
export class AuthSessionService {
  constructor(
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly store: SessionStore,
    private readonly jwtService: JwtService,
    private readonly audit: SecurityAuditService,
    @InjectRepository(IamSession) private readonly repository: Repository<IamSession>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly loginProtection: LoginProtectionService,
    private readonly systems: SystemService
  ) {}

  async issue(userId: string, context: SessionContext & { req: Request; methods: string[] }): Promise<IssuedTokens> {
    const { req } = context;
    const mode = context.forceCookie ? 'cookie' : this.resolveMode(req);
    if (!(await this.assertAccountActive(userId, req))) {
      throw this.authError(AUTH_ERROR_CODES.accountDisabled);
    }
    const flags = await this.accountFlags(userId);
    const kind = flags.kind;
    const system = await this.systems.resolveTarget(
      userId,
      context.system,
      context.methods.includes('password') ? [SYSTEM_CONSOLE, 'client'] : ['client', SYSTEM_CONSOLE]
    );
    const ttl = this.policy.accessTokenTtl[mode];
    const idleSeconds = Math.max(this.policy.idle[kind], ttl);
    const now = Date.now();
    const sid = randomUUID();
    const refreshToken = this.newRefreshToken(sid);
    const session: StoredSession = {
      sid,
      userId,
      mode,
      idleSeconds,
      refreshTokenHash: this.hashToken(refreshToken.slice(sid.length + 1)),
      previousRefreshTokenHash: null,
      previousValidUntil: 0,
      idleExpiresAt: now + idleSeconds * 1000,
      absoluteExpiresAt: now + Math.max(this.policy.absolute[kind], idleSeconds) * 1000,
      mustChangePassword: flags.mustChangePassword,
      authenticatedAt: context.methods.includes('password') ? now : 0,
      system: system.code
    };
    await this.store.save(session);
    try {
      await this.repository.insert({
        id: sid,
        userId,
        mode,
        authMethods: context.methods.join(','),
        refreshTokenHash: session.refreshTokenHash,
        ip: clientAddress(req),
        userAgent: this.userAgent(req),
        mustChangePassword: flags.mustChangePassword,
        authenticatedAt: context.methods.includes('password') ? new Date(now) : null,
        systemCode: system.code,
        lastRefreshedAt: new Date(now),
        idleExpiresAt: new Date(session.idleExpiresAt),
        absoluteExpiresAt: new Date(session.absoluteExpiresAt),
        revokedAt: null,
        revokeReason: null
      });
    } catch (error) {
      await this.store.delete(sid, userId);
      throw error;
    }
    const accessToken = this.signAccessToken(userId, sid, mode, ttl);
    if (mode === 'cookie' && context.res) {
      this.setAuthCookies(context.res, accessToken, refreshToken, { accessMaxAge: ttl, refreshMaxAge: idleSeconds });
    }
    await this.audit.record(req, {
      action: AuditActions.loginSuccess,
      result: 'success',
      userId,
      sessionId: sid,
      target: context.methods.join('+'),
      details: { mode, kind, system: system.code }
    });
    return mode === 'cookie' ? { expires_in: ttl } : { access_token: accessToken, refresh_token: refreshToken, expires_in: ttl };
  }

  async verifyAccessToken(token: string | undefined): Promise<RequestUser> {
    if (!token) {
      throw this.authError(AUTH_ERROR_CODES.tokenInvalid);
    }
    let payload: { sub?: string; sid?: string; am?: AuthMode };
    try {
      payload = this.jwtService.verify(token);
    } catch {
      throw this.authError(AUTH_ERROR_CODES.tokenInvalid);
    }
    return this.verifyPayload(payload);
  }

  async verifyPayload(payload: { sub?: string; sid?: string; am?: AuthMode } | undefined): Promise<RequestUser> {
    if (!payload?.sub || !payload?.sid) {
      throw this.authError(AUTH_ERROR_CODES.tokenInvalid);
    }
    const session = await this.store.get(payload.sid);
    if (!session || session.userId !== payload.sub) {
      throw this.authError(AUTH_ERROR_CODES.tokenInvalid);
    }
    if (session.revoked) {
      throw this.authError(session.revokeReason === 'disabled' ? AUTH_ERROR_CODES.accountDisabled : AUTH_ERROR_CODES.tokenInvalid);
    }
    if (Date.now() >= session.absoluteExpiresAt) {
      await this.revokeStored(session, 'expired');
      throw this.authError(AUTH_ERROR_CODES.tokenInvalid);
    }
    return {
      id: payload.sub,
      sessionId: payload.sid,
      authMode: payload.am ?? 'bearer',
      mustChangePassword: session.mustChangePassword === true,
      authenticatedAt: session.authenticatedAt ?? 0,
      system: session.system ?? SYSTEM_CONSOLE
    };
  }

  async refresh(context: SessionContext & { refreshToken?: string }): Promise<IssuedTokens> {
    const { req } = context;
    const cookieToken = context.req && requestCookie(context.req, REFRESH_TOKEN_COOKIE);
    const token = cookieToken ?? context.refreshToken;
    const mode: AuthMode = cookieToken ? 'cookie' : 'bearer';
    const reject = async (reason: string, code: number): Promise<never> => {
      await this.audit.record(req, { action: AuditActions.tokenRefresh, result: 'failure', reason, details: { mode } });
      throw this.authError(code, reason);
    };
    if (!token) {
      return reject('缺少刷新令牌', AUTH_ERROR_CODES.refreshRejected);
    }
    const separator = token.indexOf('.');
    const sid = token.slice(0, separator);
    const secret = token.slice(separator + 1);
    if (!sid || !secret) {
      return reject('刷新令牌格式无效', AUTH_ERROR_CODES.refreshRejected);
    }
    if (!(await this.acquireLock(sid))) {
      return reject('刷新请求过于频繁', AUTH_ERROR_CODES.refreshRejected);
    }
    try {
      const session = await this.store.get(sid);
      if (!session || session.mode !== mode || session.revoked) {
        return reject('会话已失效', AUTH_ERROR_CODES.refreshRejected);
      }
      const now = Date.now();
      const hash = this.hashToken(secret);
      const isCurrent = hash === session.refreshTokenHash;
      const withinGrace = session.previousRefreshTokenHash === hash && now < session.previousValidUntil;
      if (!isCurrent && !withinGrace) {
        await this.revokeStored(session, 'refresh_token_reused');
        await this.audit.record(req, {
          action: AuditActions.refreshTokenReused,
          result: 'denied',
          userId: session.userId,
          sessionId: sid,
          details: { mode }
        });
        return reject('刷新令牌已被使用，会话已吊销', AUTH_ERROR_CODES.refreshRejected);
      }
      if (now >= session.absoluteExpiresAt) {
        await this.revokeStored(session, 'expired');
        return reject('会话已过期', AUTH_ERROR_CODES.refreshRejected);
      }
      if (!(await this.assertAccountActive(session.userId))) {
        return reject('账号已停用', AUTH_ERROR_CODES.accountDisabled);
      }
      const refreshToken = this.newRefreshToken(sid);
      session.previousRefreshTokenHash = session.refreshTokenHash;
      session.previousValidUntil = now + this.policy.refreshGraceSeconds * 1000;
      session.refreshTokenHash = this.hashToken(refreshToken.slice(sid.length + 1));
      session.idleExpiresAt = now + session.idleSeconds * 1000;
      await this.store.save(session);
      await this.repository.update(sid, {
        refreshTokenHash: session.refreshTokenHash,
        lastRefreshedAt: new Date(now),
        idleExpiresAt: new Date(session.idleExpiresAt)
      });
      const accessToken = this.signAccessToken(session.userId, sid, session.mode, this.policy.accessTokenTtl[session.mode]);
      if (session.mode === 'cookie' && context.res) {
        this.setAuthCookies(context.res, accessToken, refreshToken, {
          accessMaxAge: this.policy.accessTokenTtl.cookie,
          refreshMaxAge: session.idleSeconds
        });
      }
      await this.audit.record(req, {
        action: AuditActions.tokenRefresh,
        result: 'success',
        userId: session.userId,
        sessionId: sid,
        details: { mode: session.mode, previous: withinGrace && !isCurrent }
      });
      return session.mode === 'cookie'
        ? { expires_in: this.policy.accessTokenTtl.cookie }
        : { access_token: accessToken, refresh_token: refreshToken, expires_in: this.policy.accessTokenTtl.bearer };
    } finally {
      await this.store.releaseLock(sid);
    }
  }

  async logout(user: RequestUser, context: SessionContext = {}): Promise<void> {
    await this.revoke(user.sessionId, user.id, 'logout');
    await this.audit.record(context.req, {
      action: AuditActions.logout,
      result: 'success',
      userId: user.id,
      sessionId: user.sessionId,
      details: { mode: user.authMode }
    });
    if (user.authMode === 'cookie' && context.res) {
      this.clearAuthCookies(context.res);
    }
  }

  async revoke(sessionId: string, userId: string, reason: string): Promise<void> {
    await this.store.markRevoked(sessionId, userId, reason);
    await this.repository.update({ id: sessionId, revokedAt: IsNull() }, { revokedAt: new Date(), revokeReason: reason });
  }

  async revokeAll(userId: string, reason: string, request?: Request, exceptSessionId?: string): Promise<number> {
    const sessionIds = await this.store.list(userId);
    let revoked = 0;
    for (const sessionId of sessionIds) {
      if (sessionId === exceptSessionId) {
        continue;
      }
      if (await this.store.markRevoked(sessionId, userId, reason)) {
        revoked += 1;
      }
    }
    await this.repository.update(
      exceptSessionId ? { userId, revokedAt: IsNull(), id: Not(exceptSessionId) } : { userId, revokedAt: IsNull() },
      { revokedAt: new Date(), revokeReason: reason }
    );
    await this.audit.record(request, {
      action: AuditActions.sessionRevoked,
      result: reason === 'disabled' ? 'denied' : 'success',
      userId,
      reason,
      details: { count: revoked }
    });
    return revoked;
  }

  async assertAccountActive(userId: string, request?: Request): Promise<boolean> {
    const key = this.accountStatusKey(userId);
    const cached = await this.redis.get(key);
    let active = cached === '1';
    if (cached === null) {
      const user = await this.dataSource.getRepository(User).findOne({ where: { id: userId }, select: { id: true, isActive: true } });
      active = user?.isActive === true;
      await this.redis.set(key, active ? '1' : '0', 'EX', this.policy.accountStatusCacheSeconds);
    }
    if (!active) {
      await this.audit.record(request, {
        action: AuditActions.accountDisabled,
        result: 'denied',
        userId
      });
      await this.revokeAll(userId, 'disabled', request);
    }
    return active;
  }

  async invalidateAccountStatus(userId: string): Promise<void> {
    await this.redis.del(this.accountStatusKey(userId));
  }

  async passwordChanged(userId: string, currentSessionId: string): Promise<void> {
    const session = await this.store.get(currentSessionId);
    if (session && !session.revoked) {
      session.mustChangePassword = false;
      await this.store.save(session);
    }
    await this.repository.update({ id: currentSessionId }, { mustChangePassword: false });
    await this.revokeAll(userId, 'password_changed', undefined, currentSessionId);
  }

  async reauthenticate(user: RequestUser, password: string, context: SessionContext = {}): Promise<void> {
    const account = await this.dataSource.getRepository(User).findOne({ where: { id: user.id }, relations: { password: true } });
    if (!account?.password?.password) {
      throw new BadRequestException({ message: '当前账号未设置密码，无法验证身份' });
    }
    const attempt = loginAttemptFrom(context.req, account.username);
    if (!(await verifyPassword(account.password.password, password))) {
      await this.loginProtection.recordFailure(attempt, 'wrong password', context.req);
      await this.audit.record(context.req, {
        action: AuditActions.reauthFailure,
        result: 'failure',
        userId: user.id,
        sessionId: user.sessionId,
        reason: 'wrong password'
      });
      throw new BadRequestException({ message: AUTH_ERROR_MESSAGES[AUTH_ERROR_CODES.reauthFailed], code: AUTH_ERROR_CODES.reauthFailed });
    }
    await this.loginProtection.recordSuccess(account.username);
    const session = await this.store.get(user.sessionId);
    if (!session || session.revoked) {
      throw this.authError(AUTH_ERROR_CODES.tokenInvalid);
    }
    const now = Date.now();
    session.authenticatedAt = now;
    await this.store.save(session);
    await this.repository.update({ id: user.sessionId }, { authenticatedAt: new Date(now) });
    await this.audit.record(context.req, {
      action: AuditActions.reauthSuccess,
      result: 'success',
      userId: user.id,
      sessionId: user.sessionId
    });
  }

  async accountFlags(userId: string): Promise<{ kind: AccountKind; mustChangePassword: boolean }> {
    const user = await this.dataSource.getRepository(User).findOne({
      where: { id: userId },
      select: { kind: true, mustChangePassword: true }
    });
    return { kind: user?.kind === 'staff' ? 'staff' : 'customer', mustChangePassword: user?.mustChangePassword === true };
  }

  authError(code: number, message: string = AUTH_ERROR_MESSAGES[code]): HttpException {
    return new HttpException({ message, code }, HttpStatus.UNAUTHORIZED);
  }

  private resolveMode(req: Request): AuthMode {
    return req.headers[AUTH_MODE_HEADER] === 'cookie' ? 'cookie' : 'bearer';
  }

  private newRefreshToken(sid: string): string {
    return `${sid}.${randomBytes(32).toString('base64url')}`;
  }

  private hashToken(secret: string): string {
    return createHash('sha256').update(secret).digest('hex');
  }

  private signAccessToken(userId: string, sid: string, mode: AuthMode, ttl: number): string {
    return this.jwtService.sign({ sub: userId, sid, am: mode }, { expiresIn: ttl });
  }

  private async acquireLock(sid: string): Promise<boolean> {
    for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt += 1) {
      if (await this.store.acquireLock(sid)) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, LOCK_WAIT_MS));
    }
    return false;
  }

  private async revokeStored(session: StoredSession, reason: string): Promise<void> {
    await this.store.markRevoked(session.sid, session.userId, reason);
    await this.repository.update({ id: session.sid, revokedAt: IsNull() }, { revokedAt: new Date(), revokeReason: reason });
  }

  private accountStatusKey(userId: string): string {
    return `iam:user-active:${userId}`;
  }

  private userAgent(req: Request): string | null {
    const agent = req.headers['user-agent'];
    return (Array.isArray(agent) ? agent[0] : agent)?.slice(0, USER_AGENT_LENGTH) ?? null;
  }

  private baseCookieOptions(): Pick<CookieOptions, 'secure'> {
    return { secure: this.policy.cookieSecure };
  }

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string, maxAge: { accessMaxAge: number; refreshMaxAge: number }): void {
    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
      ...this.baseCookieOptions(),
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: maxAge.accessMaxAge * 1000
    });
    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
      ...this.baseCookieOptions(),
      httpOnly: true,
      sameSite: 'strict',
      path: this.policy.refreshCookiePath,
      maxAge: maxAge.refreshMaxAge * 1000
    });
    res.cookie(CSRF_COOKIE, randomBytes(16).toString('hex'), {
      ...this.baseCookieOptions(),
      httpOnly: false,
      sameSite: 'strict',
      path: '/',
      maxAge: maxAge.refreshMaxAge * 1000
    });
  }

  clearAuthCookies(res: Response): void {
    res.clearCookie(ACCESS_TOKEN_COOKIE, { ...this.baseCookieOptions(), httpOnly: true, sameSite: 'lax', path: '/' });
    res.clearCookie(REFRESH_TOKEN_COOKIE, {
      ...this.baseCookieOptions(),
      httpOnly: true,
      sameSite: 'strict',
      path: this.policy.refreshCookiePath
    });
    res.clearCookie(CSRF_COOKIE, { ...this.baseCookieOptions(), httpOnly: false, sameSite: 'strict', path: '/' });
  }
}
