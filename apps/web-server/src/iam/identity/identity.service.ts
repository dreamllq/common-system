import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import Redis from 'ioredis';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { REDIS_CLIENT } from 'src/redis/redis.module';
import { User } from 'src/users/user.entity';
import {
  AuditActions,
  SecurityAuditService,
} from '../audit/security-audit.service';
import {
  AuthSessionService,
  type IssuedTokens,
} from '../session/auth-session.service';
import {
  defaultSystemCodes,
  SystemService,
} from '../authz/system/system.service';
import { IamIdentity } from './iam-identity.entity';
import { IamIdentityProvider } from './iam-identity-provider.entity';
import {
  IDENTITY_PROVIDER_REGISTRY,
  IDENTITY_PROVIDERS,
  type IdentityProvider,
  type IdentityProviderKind,
  type IdentityProfile,
  type ProviderSettings,
} from './identity-provider';
import { IdentityExchangeError, PROVIDER_ERROR_CODES } from './identity-http';

export const IDENTITY_STATE_TTL_SECONDS = 600;

type IdentityMode = 'login' | 'bind';

export interface IdentityState {
  provider: IdentityProviderKind;
  mode: IdentityMode;
  system?: string;
  returnTo: string;
  userId?: string;
}

export interface ProviderUpdate {
  name?: string;
  enabled?: boolean;
  clientId?: string;
  clientSecret?: string;
  scopes?: string;
  autoRegister?: boolean;
  redirectUri?: string;
  endpoints?: Record<string, string> | null;
}

export interface ProviderView {
  provider: IdentityProviderKind;
  name: string;
  label: string;
  enabled: boolean;
  clientId: string;
  secretSet: boolean;
  scopes: string;
  autoRegister: boolean;
  redirectUri: string;
  endpoints: Record<string, string> | null;
}

const FALLBACK_RETURN = '/';
const STATE_KEY = 'iam:identity:state:';

/**
 * The callback sends the browser back to the front end. Behind one origin a path is enough; when the
 * front end lives on another origin (LWS_WEB_URL) a path is resolved against it and an absolute url
 * is accepted only for exactly that origin, so the callback can never become an open redirect.
 */
export const safeReturnTo = (value: unknown, webUrl?: string): string => {
  const base = (webUrl ?? process.env.LWS_WEB_URL ?? '').replace(/\/+$/, '');
  const home = base ? `${base}/` : FALLBACK_RETURN;
  if (typeof value !== 'string' || value.length === 0 || value.includes('\\')) {
    return home;
  }
  if (value.startsWith('/') && !value.startsWith('//')) {
    return `${base}${value}`;
  }
  if (base && /^https?:\/\//i.test(value)) {
    try {
      return new URL(value).origin === new URL(base).origin ? value : home;
    } catch {
      return home;
    }
  }
  return home;
};

const maskOpenId = (openId: string): string =>
  openId.length > 6 ? `${openId.slice(0, 3)}…${openId.slice(-4)}` : '…';

@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);

  constructor(
    @InjectRepository(IamIdentityProvider)
    private readonly configurations: Repository<IamIdentityProvider>,
    @InjectRepository(IamIdentity)
    private readonly identities: Repository<IamIdentity>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,
    @Inject(IDENTITY_PROVIDER_REGISTRY)
    private readonly providers: Record<IdentityProviderKind, IdentityProvider>,
    private readonly sessions: AuthSessionService,
    private readonly systems: SystemService,
    private readonly audit: SecurityAuditService,
  ) {}

  async listProviders(): Promise<ProviderView[]> {
    const rows = await this.configurations.find({
      order: { createDate: 'ASC' },
    });
    return rows.map((row) => this.view(row));
  }

  async enabledProviders(): Promise<
    Array<{ provider: IdentityProviderKind; name: string }>
  > {
    const rows = await this.configurations.find({
      where: { enabled: true },
      order: { createDate: 'ASC' },
    });
    return rows.map((row) => ({ provider: row.provider, name: row.name }));
  }

  async updateProvider(
    kind: IdentityProviderKind,
    update: ProviderUpdate,
  ): Promise<ProviderView> {
    const row = await this.configuration(kind);
    if (update.name !== undefined) {
      row.name = update.name.trim();
    }
    if (update.clientId !== undefined) {
      row.clientId = update.clientId.trim();
    }
    if (update.clientSecret !== undefined && update.clientSecret !== '') {
      row.clientSecret = update.clientSecret;
    }
    if (update.enabled !== undefined) {
      if (update.enabled && !(row.clientId && row.clientSecret)) {
        throw new BadRequestException({
          message: '启用前请先填写 AppID 与 AppSecret',
        });
      }
      row.enabled = update.enabled;
    }
    if (update.scopes !== undefined) {
      row.scopes = update.scopes.trim();
    }
    if (update.autoRegister !== undefined) {
      row.autoRegister = update.autoRegister;
    }
    if (update.redirectUri !== undefined) {
      row.redirectUri = update.redirectUri.trim();
    }
    if (update.endpoints !== undefined) {
      row.endpoints =
        update.endpoints && Object.keys(update.endpoints).length > 0
          ? update.endpoints
          : null;
    }
    await this.configurations.save(row);
    return this.view(row);
  }

  redirectUriOf(row: IamIdentityProvider): string {
    if (row.redirectUri) {
      return row.redirectUri;
    }
    const base = (
      process.env.LWS_SERVER_URL ||
      `${process.env.LWS_PROTOCOL || 'http'}://${process.env.LWS_HOST || '127.0.0.1'}`
    ).replace(/\/+$/, '');
    return `${base}/api/auth/identity/${row.provider}/callback`;
  }

  async begin(input: {
    provider: IdentityProviderKind;
    mode: IdentityMode;
    system?: string;
    returnTo?: string;
    userId?: string;
  }): Promise<{ url: string; state: string }> {
    const row = await this.usable(input.provider);
    const state = randomBytes(24).toString('hex');
    const value: IdentityState = {
      provider: row.provider,
      mode: input.mode,
      system: input.system,
      returnTo: safeReturnTo(input.returnTo),
      userId: input.userId,
    };
    await this.redis.set(
      `${STATE_KEY}${state}`,
      JSON.stringify(value),
      'EX',
      IDENTITY_STATE_TTL_SECONDS,
    );
    const url = this.providers[row.provider].authorizationUrl(
      this.settingsOf(row),
      {
        redirectUri: this.redirectUriOf(row),
        state,
      },
    );
    return { url, state };
  }

  async consume(state: string | undefined): Promise<IdentityState> {
    if (!state) {
      throw new IdentityExchangeError('identity', 'stateInvalid', '缺少 state');
    }
    const raw = await this.redis.getdel(`${STATE_KEY}${state}`);
    if (!raw) {
      throw new IdentityExchangeError(
        'identity',
        'stateInvalid',
        'state 已过期或已使用，请重新发起登录',
      );
    }
    return JSON.parse(raw) as IdentityState;
  }

  async exchange(state: IdentityState, code: string): Promise<IdentityProfile> {
    const row = await this.usable(state.provider);
    return this.providers[row.provider].exchange(this.settingsOf(row), {
      code,
      redirectUri: this.redirectUriOf(row),
    });
  }

  async loginWith(
    profile: IdentityProfile,
    row: IamIdentityProvider,
    system: string | undefined,
    request?: Request,
  ): Promise<User> {
    const identity = await this.identities.findOne({
      where: { provider: row.provider, openId: profile.openId },
      relations: { user: true },
    });
    if (identity) {
      await this.touch(identity, profile);
      return identity.user;
    }
    if (!row.autoRegister) {
      throw new HttpException(
        {
          message:
            '这个第三方账号还没有绑定本系统账号，请先用其它方式登录后绑定',
          code: PROVIDER_ERROR_CODES.notRegistered,
        },
        HttpStatus.FORBIDDEN,
      );
    }
    const user = new User();
    user.kind = 'customer';
    user.nickName = profile.nickname ?? '新用户';
    user.headimg = profile.avatar;
    const saved = await this.users.save(user);
    user.id = saved.id;
    await this.identities.save(
      this.identities.create({
        userId: user.id,
        provider: row.provider,
        openId: profile.openId,
        unionId: profile.unionId,
        nickname: profile.nickname,
        avatar: profile.avatar,
      }),
    );
    await this.systems.setGrants(user.id, defaultSystemCodes('customer'));
    await this.audit.record(request, {
      action: AuditActions.identityRegistered,
      result: 'success',
      userId: user.id,
      target: row.provider,
    });
    return user;
  }

  async bindTo(
    profile: IdentityProfile,
    row: IamIdentityProvider,
    userId: string,
    request?: Request,
  ): Promise<IamIdentity> {
    const identity = await this.identities.findOne({
      where: { provider: row.provider, openId: profile.openId },
      relations: { user: true },
    });
    if (identity) {
      if (identity.userId !== userId) {
        throw new HttpException(
          {
            message: '这个第三方账号已经绑定了另一个账号',
            code: PROVIDER_ERROR_CODES.alreadyBound,
          },
          HttpStatus.CONFLICT,
        );
      }
      await this.touch(identity, profile);
      return identity;
    }
    const saved = await this.identities.save(
      this.identities.create({
        userId,
        provider: row.provider,
        openId: profile.openId,
        unionId: profile.unionId,
        nickname: profile.nickname,
        avatar: profile.avatar,
      }),
    );
    await this.audit.record(request, {
      action: AuditActions.identityBound,
      result: 'success',
      userId,
      target: row.provider,
    });
    return saved;
  }

  async listForUser(userId: string): Promise<Array<Record<string, unknown>>> {
    const rows = await this.identities.find({
      where: { userId },
      order: { createDate: 'ASC' },
    });
    return rows.map((row) => ({
      id: row.id,
      provider: row.provider,
      label: this.providers[row.provider].label,
      account: maskOpenId(row.openId),
      nickname: row.nickname,
      avatar: row.avatar,
      createDate: row.createDate,
    }));
  }

  async unbind(
    userId: string,
    identityId: string,
    request?: Request,
  ): Promise<void> {
    const identity = await this.identities.findOne({
      where: { id: identityId },
      relations: { user: true },
    });
    if (!identity || identity.userId !== userId) {
      throw new BadRequestException({ message: '绑定不存在' });
    }
    const user = await this.users.findOne({
      where: { id: userId },
      relations: {
        password: true,
        weixinPlatformUsers: true,
        identities: true,
      },
    });
    const others =
      (user?.identities ?? []).filter((row) => row.id !== identityId).length >
      0;
    const hasPassword = !!user?.password?.password;
    const hasWeixin = (user?.weixinPlatformUsers ?? []).length > 0;
    if (!others && !hasPassword && !hasWeixin && !user?.mobile) {
      throw new BadRequestException({
        message: '这是最后一种登录方式，请先绑定其它方式或设置密码',
        code: PROVIDER_ERROR_CODES.lastLoginMethod,
      });
    }
    await this.identities.delete(identityId);
    await this.audit.record(request, {
      action: AuditActions.identityUnbound,
      result: 'success',
      userId,
      target: identity.provider,
    });
  }

  async login(
    input: { provider: IdentityProviderKind; code: string; state: string },
    request: Request,
    response?: Response,
  ): Promise<IssuedTokens> {
    try {
      return await this.loginWithState(input, request, response);
    } catch (error) {
      if (error instanceof IdentityExchangeError) {
        const denied = error.code === 'stateInvalid';
        throw new HttpException(
          { message: error.message, code: PROVIDER_ERROR_CODES[error.code] },
          denied ? HttpStatus.FORBIDDEN : HttpStatus.BAD_REQUEST,
        );
      }
      throw error;
    }
  }

  private async loginWithState(
    input: { provider: IdentityProviderKind; code: string; state: string },
    request: Request,
    response?: Response,
  ): Promise<IssuedTokens> {
    const state = await this.consume(input.state);
    if (state.mode !== 'login' || state.provider !== input.provider) {
      throw new IdentityExchangeError(
        input.provider,
        'stateInvalid',
        'state 与本次登录不匹配，请重新发起登录',
      );
    }
    const row = await this.usable(input.provider);
    const profile = await this.exchange(state, input.code);
    const user = await this.loginWith(profile, row, state.system, request);
    const tokens = await this.sessions.issue(user.id, {
      req: request,
      res: response,
      methods: [row.provider],
      system: state.system,
    });
    await this.audit.record(request, {
      action: AuditActions.identityLogin,
      result: 'success',
      userId: user.id,
      target: row.provider,
    });
    return tokens;
  }

  async handleCallback(
    input: { code?: string; state?: string },
    request: Request,
    response: Response,
  ): Promise<string> {
    let returnTo = FALLBACK_RETURN;
    try {
      const state = await this.consume(input.state);
      returnTo = state.returnTo;
      const row = await this.usable(state.provider);
      if (!input.code) {
        throw new IdentityExchangeError(
          state.provider,
          'exchangeFailed',
          '第三方没有返回授权码',
        );
      }
      const profile = await this.exchange(state, input.code);
      if (state.mode === 'bind') {
        if (!state.userId) {
          throw new IdentityExchangeError(
            state.provider,
            'stateInvalid',
            '绑定请求缺少账号',
          );
        }
        await this.bindTo(profile, row, state.userId, request);
        return withQuery(returnTo, { bound: row.provider });
      }
      const user = await this.loginWith(profile, row, state.system, request);
      await this.sessions.issue(user.id, {
        req: request,
        res: response,
        methods: [row.provider],
        system: state.system,
        forceCookie: true,
      });
      await this.audit.record(request, {
        action: AuditActions.identityLogin,
        result: 'success',
        userId: user.id,
        target: row.provider,
      });
      return returnTo;
    } catch (error) {
      const failure = this.describeFailure(error);
      this.logger.warn(`identity callback failed: ${failure.message}`);
      await this.audit.record(request, {
        action: AuditActions.identityLogin,
        result: 'failure',
        reason: failure.message,
        target: failure.provider,
      });
      return withQuery(returnTo, {
        error: String(failure.code),
        message: failure.message,
      });
    }
  }

  private async touch(
    identity: IamIdentity,
    profile: IdentityProfile,
  ): Promise<void> {
    if (
      identity.nickname !== profile.nickname ||
      identity.avatar !== profile.avatar ||
      identity.unionId !== profile.unionId
    ) {
      identity.nickname = profile.nickname;
      identity.avatar = profile.avatar;
      identity.unionId = profile.unionId;
      await this.identities.save(identity);
    }
  }

  private settingsOf(row: IamIdentityProvider): ProviderSettings {
    return {
      clientId: row.clientId,
      clientSecret: row.clientSecret,
      scopes: row.scopes,
      endpoints: row.endpoints,
    };
  }

  private view(row: IamIdentityProvider): ProviderView {
    return {
      provider: row.provider,
      name: row.name,
      label: this.providers[row.provider].label,
      enabled: row.enabled,
      clientId: row.clientId,
      secretSet: row.clientSecret.length > 0,
      scopes: row.scopes,
      autoRegister: row.autoRegister,
      redirectUri: this.redirectUriOf(row),
      endpoints: row.endpoints,
    };
  }

  private async configuration(kind: string): Promise<IamIdentityProvider> {
    if (!(IDENTITY_PROVIDERS as readonly string[]).includes(kind)) {
      throw new BadRequestException({ message: `不支持的第三方平台：${kind}` });
    }
    const row = await this.configurations.findOne({
      where: { provider: kind as IdentityProviderKind },
    });
    if (!row) {
      throw new BadRequestException({
        message: `第三方平台 ${kind} 尚未初始化`,
      });
    }
    return row;
  }

  private async usable(kind: string): Promise<IamIdentityProvider> {
    const row = await this.configuration(kind);
    if (!row.enabled) {
      throw new HttpException(
        {
          message: `${row.name}登录没有启用`,
          code: PROVIDER_ERROR_CODES.exchangeFailed,
        },
        HttpStatus.FORBIDDEN,
      );
    }
    return row;
  }

  private describeFailure(error: unknown): {
    code: number;
    message: string;
    provider?: string;
  } {
    if (error instanceof IdentityExchangeError) {
      return {
        code: PROVIDER_ERROR_CODES[error.code],
        message: error.message,
        provider: error.provider,
      };
    }
    if (error instanceof HttpException) {
      const body = error.getResponse();
      const details =
        typeof body === 'object' && body !== null
          ? (body as Record<string, unknown>)
          : {};
      return {
        code:
          typeof details.code === 'number' ? details.code : error.getStatus(),
        message:
          typeof details.message === 'string' ? details.message : error.message,
      };
    }
    return {
      code: PROVIDER_ERROR_CODES.exchangeFailed,
      message: '第三方登录失败，请稍后重试',
    };
  }
}

const withQuery = (path: string, query: Record<string, string>): string => {
  const separator = path.includes('?') ? '&' : '?';
  const search = new URLSearchParams(query);
  return `${path}${separator}${search.toString()}`;
};
