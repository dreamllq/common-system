import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { UsersService } from '../users/users.service';
import { SmsService } from 'src/sms/sms.service';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { v4 as uuidv4 } from 'uuid';
import { SmsTypeEnum } from 'src/sms/types';
import { WeixinMiniProgramService } from 'src/weixin-platform/weixin-mini-program/weixin-mini-program.service';
import { hashPassword, needsRehash, verifyPassword } from 'src/common/password-hash';
import { loginAttemptFrom } from 'src/iam/login-protection/login-protection.service';
import { AuthSessionService, type IssuedTokens, type RequestUser, type SessionContext } from 'src/iam/session/auth-session.service';
import { LoginProtectionService } from 'src/iam/login-protection/login-protection.service';

type LoginContext = SessionContext & { req: Request };

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly authSessionService: AuthSessionService,
    private readonly loginProtection: LoginProtectionService,
    private readonly smsService: SmsService,
    private readonly cacheService: CustomCacheService,
    private readonly weixinMiniProgramService: WeixinMiniProgramService
  ) {}

  async validateUser(username: string, presented: string, request?: Request): Promise<any> {
    const attempt = loginAttemptFrom(request, username);
    await this.loginProtection.assertAllowed(attempt, request);
    const user = await this.usersService.findUserByName(username, { password: true });
    if (!user?.password?.password) {
      await hashPassword(presented);
      await this.failLogin(attempt, 'unknown account', request);
      return null;
    }
    const matched = await verifyPassword(user.password.password, presented);
    if (!matched) {
      await this.failLogin(attempt, 'wrong password', request);
      return null;
    }
    await this.loginProtection.recordSuccess(username);
    if (needsRehash(user.password.password)) {
      await this.usersService.rehashPassword(user.id, user.password.id, presented);
    }
    const { password, ...result } = user;
    return result;
  }

  private async failLogin(attempt: ReturnType<typeof loginAttemptFrom>, reason: string, request?: Request): Promise<void> {
    const outcome = await this.loginProtection.recordFailure(attempt, reason, request);
    if (outcome.locked && outcome.scope) {
      throw this.loginProtection.lockedError(outcome.scope, outcome.lockSeconds ?? 0);
    }
  }

  verifyAccessToken(token: string | undefined) {
    return this.authSessionService.verifyAccessToken(token);
  }

  verifyPayload(payload: { sub?: string; sid?: string } | undefined) {
    return this.authSessionService.verifyPayload(payload);
  }

  logout(user: RequestUser, context: SessionContext = {}) {
    return this.authSessionService.logout(user, context);
  }

  reauthenticate(user: RequestUser, password: string, context: SessionContext): Promise<void> {
    return this.authSessionService.reauthenticate(user, password, context);
  }

  async changePassword(user: RequestUser, oldPassword: string, newPassword: string, context: SessionContext): Promise<void> {
    await this.usersService.changePassword(user.id, oldPassword, newPassword, context.req);
    await this.authSessionService.passwordChanged(user.id, user.sessionId);
  }

  refresh(context: SessionContext, refreshToken?: string): Promise<IssuedTokens> {
    return this.authSessionService.refresh({ ...context, refreshToken });
  }

  private issue(userId: string, context: LoginContext, methods: string[]): Promise<IssuedTokens> {
    return this.authSessionService.issue(userId, { ...context, methods });
  }

  login(user: { id: string }, context: LoginContext): Promise<IssuedTokens> {
    return this.issue(user.id, context, ['password']);
  }

  async loginBySmsCode(mobile, code, context: LoginContext): Promise<IssuedTokens> {
    const attempt = loginAttemptFrom(context.req);
    await this.loginProtection.assertAllowed(attempt, context.req);
    const check = await this.smsService.checkValidCode(mobile, SmsTypeEnum.Login, code);
    if (check === false) {
      const outcome = await this.loginProtection.recordFailure(attempt, 'wrong sms code', context.req);
      if (outcome.locked && outcome.scope) {
        throw this.loginProtection.lockedError(outcome.scope, outcome.lockSeconds ?? 0);
      }
      throw new HttpException({
        message: '登录失败',
        code: 11002
      }, HttpStatus.BAD_REQUEST);
    }
    const user = await this.usersService.getAndCreateByMobile(mobile);
    return this.issue(user.id, context, ['sms']);
  }

  async generateAuthCode(userId: string): Promise<string> {
    const code = uuidv4();
    await this.cacheService.set(`auth:${code}`, userId, 5 * 60);
    return code;
  }

  async getAndCheckAuthCode(code) {
    const userId = await this.cacheService.get(`auth:${code}`);
    await this.cacheService.del(`auth:${code}`);
    return userId;
  }

  async loginByCode(code, context: LoginContext): Promise<IssuedTokens> {
    const userId = await this.getAndCheckAuthCode(code);
    if (!userId) {
      throw new HttpException({
        message: '登录失败',
        code: 11003
      }, HttpStatus.BAD_REQUEST);
    }
    const user = await this.usersService.findOne(userId);
    return this.issue(user.id, context, ['code']);
  }

  async loginByWeixin(data, context: LoginContext): Promise<IssuedTokens> {
    const user = await this.usersService.getUserWithAppidAndCodeOfWeixin(data.appid, data.code);
    return this.issue(user.id, context, ['weixin']);
  }

  async loginByWeixinMobile(data, context: LoginContext): Promise<IssuedTokens> {
    const res = await this.weixinMiniProgramService.getPhoneNumber(data.appid, data.code);
    const user = await this.usersService.getAndCreateByMobile(res.phoneNumber);
    return this.issue(user.id, context, ['weixin_mobile']);
  }
}
