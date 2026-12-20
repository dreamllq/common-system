import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { UsersService } from '../users/users.service';
import { SmsService } from 'src/sms/sms.service';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { v4 as uuidv4 } from 'uuid';
import { SmsTypeEnum } from 'src/sms/types';
import { WeixinMiniProgramService } from 'src/weixin-platform/weixin-mini-program/weixin-mini-program.service';
import { needsRehash, verifyPassword } from 'src/common/password-hash';
import { AuthSessionService, type IssuedTokens, type RequestUser, type SessionContext } from 'src/iam/session/auth-session.service';

type LoginContext = SessionContext & { req: Request };

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly authSessionService: AuthSessionService,
    private readonly smsService: SmsService,
    private readonly cacheService: CustomCacheService,
    private readonly weixinMiniProgramService: WeixinMiniProgramService
  ) {}

  async validateUser(username: string, presented: string): Promise<any> {
    const user = await this.usersService.findUserByName(username, { password: true });
    if (!user?.password?.password) {
      return null;
    }

    const matched = await verifyPassword(user.password.password, presented);
    if (!matched) {
      return null;
    }

    if (needsRehash(user.password.password)) {
      await this.usersService.rehashPassword(user.id, user.password.id, presented);
    }

    const { password, ...result } = user;
    return result;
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
    const check = await this.smsService.checkValidCode(mobile, SmsTypeEnum.Login, code);
    if (check === false) {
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
