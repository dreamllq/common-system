import { HttpStatus } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { AuthService } from './auth.service';
import { SmsTypeEnum } from 'src/sms/types';
import { hashPassword, needsRehash, verifyPassword } from 'src/common/password-hash';

vi.mock('src/common/password-hash', () => ({
  hashPassword: vi.fn(async (plain: string) => `hashed(${plain})`),
  verifyPassword: vi.fn(),
  needsRehash: vi.fn(),
  isArgon2Hash: vi.fn(),
  sha256Hex: vi.fn()
}));

describe('AuthService', () => {
  let usersService: Record<string, Mock>;
  let authSessionService: { issue: Mock; verifyAccessToken: Mock; verifyPayload: Mock; logout: Mock; refresh: Mock; passwordChanged: Mock; reauthenticate: Mock };
  let loginProtection: { assertAllowed: Mock; recordFailure: Mock; recordSuccess: Mock };
  let smsService: { checkValidCode: Mock };
  let cacheService: { set: Mock; get: Mock; del: Mock };
  let weixinMiniProgramService: { getPhoneNumber: Mock };
  let service: AuthService;
  const context: any = { req: { headers: {}, ip: '203.0.113.9' }, res: {} };
  const issued = { accessToken: 'access-1', refreshToken: 'refresh-1', expiresIn: 60 };

  beforeEach(() => {
    usersService = {
      findUserByName: vi.fn(),
      getAndCreateByMobile: vi.fn(),
      findOne: vi.fn(),
      getUserWithAppidAndCodeOfWeixin: vi.fn(),
      remove: vi.fn(),
      rehashPassword: vi.fn(),
      changePassword: vi.fn()
    };
    authSessionService = {
      issue: vi.fn().mockResolvedValue(issued),
      verifyAccessToken: vi.fn(),
      verifyPayload: vi.fn(),
      logout: vi.fn(),
      refresh: vi.fn(),
      passwordChanged: vi.fn(),
      reauthenticate: vi.fn()
    };
    loginProtection = {
      assertAllowed: vi.fn(),
      recordFailure: vi.fn().mockResolvedValue({ failures: 1, locked: false, scope: null, lockSeconds: null }),
      recordSuccess: vi.fn()
    };
    smsService = { checkValidCode: vi.fn() };
    cacheService = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    weixinMiniProgramService = { getPhoneNumber: vi.fn() };
    service = new AuthService(
      usersService as any,
      authSessionService as any,
      loginProtection as any,
      smsService as any,
      cacheService as any,
      weixinMiniProgramService as any
    );
    (verifyPassword as Mock).mockReset();
    (needsRehash as Mock).mockReset();
  });

  describe('validateUser', () => {
    const storedUser = {
      id: 'u1',
      username: 'admin',
      mobile: '13800000000',
      password: { id: 'p1', password: 'stored-hash' }
    };

    it('returns the user without the password when the password matches', async () => {
      usersService.findUserByName.mockResolvedValue(storedUser);
      (verifyPassword as Mock).mockResolvedValue(true);
      (needsRehash as Mock).mockReturnValue(false);

      await expect(service.validateUser('admin', 'plain')).resolves.toEqual({
        id: 'u1',
        username: 'admin',
        mobile: '13800000000'
      });
      expect(usersService.findUserByName).toHaveBeenCalledWith('admin', { password: true });
      expect(verifyPassword).toHaveBeenCalledWith('stored-hash', 'plain');
      expect(usersService.rehashPassword).not.toHaveBeenCalled();
    });

    it('rehashes a legacy hash after a successful login', async () => {
      usersService.findUserByName.mockResolvedValue(storedUser);
      (verifyPassword as Mock).mockResolvedValue(true);
      (needsRehash as Mock).mockReturnValue(true);

      await service.validateUser('admin', 'plain');

      expect(usersService.rehashPassword).toHaveBeenCalledWith('u1', 'p1', 'plain');
    });

    it('returns null when the password does not match', async () => {
      usersService.findUserByName.mockResolvedValue(storedUser);
      (verifyPassword as Mock).mockResolvedValue(false);

      await expect(service.validateUser('admin', 'other')).resolves.toBeNull();
      expect(usersService.rehashPassword).not.toHaveBeenCalled();
    });

    it('returns null when the user or the password record is missing', async () => {
      usersService.findUserByName.mockResolvedValue(undefined);
      await expect(service.validateUser('nobody', 'plain')).resolves.toBeNull();

      usersService.findUserByName.mockResolvedValue({ id: 'u2', password: null });
      await expect(service.validateUser('nobody', 'plain')).resolves.toBeNull();
    });
  });

  describe('login protection', () => {
    const storedUser = { id: 'u1', username: 'admin', password: { id: 'p1', password: 'stored-hash' } };

    it('asks the protection service before it looks the account up', async () => {
      usersService.findUserByName.mockResolvedValue(storedUser);
      (verifyPassword as Mock).mockResolvedValue(true);

      await service.validateUser('admin', 'secret');

      expect(loginProtection.assertAllowed).toHaveBeenCalledWith({ username: 'admin', ip: null }, undefined);
    });

    it('counts a wrong password and reports it without a request origin', async () => {
      usersService.findUserByName.mockResolvedValue(storedUser);
      (verifyPassword as Mock).mockResolvedValue(false);

      await expect(service.validateUser('admin', 'wrong')).resolves.toBeNull();

      expect(loginProtection.recordFailure).toHaveBeenCalledWith({ username: 'admin', ip: null }, 'wrong password', undefined);
      expect(loginProtection.recordSuccess).not.toHaveBeenCalled();
    });

    it('counts an unknown account and spends the same hashing time as for a real one', async () => {
      usersService.findUserByName.mockResolvedValue(undefined);

      await expect(service.validateUser('nobody', 'plain')).resolves.toBeNull();

      expect(hashPassword as Mock).toHaveBeenCalledWith('plain');
      expect(loginProtection.recordFailure).toHaveBeenCalledWith({ username: 'nobody', ip: null }, 'unknown account', undefined);
    });

    it('derives the network address of the attempt from the request', async () => {
      usersService.findUserByName.mockResolvedValue(undefined);
      const request = { ip: '203.0.113.9' };

      await service.validateUser('admin', 'wrong', request as any);

      expect(loginProtection.assertAllowed).toHaveBeenCalledWith({ username: 'admin', ip: '203.0.113.9' }, request);
    });

    it('tells the caller when the failure locked the account', async () => {
      usersService.findUserByName.mockResolvedValue(storedUser);
      (verifyPassword as Mock).mockResolvedValue(false);
      loginProtection.recordFailure.mockResolvedValue({ failures: 5, locked: true, scope: 'account', lockSeconds: 900 });
      const lockedError = vi.fn(() => 'locked-error');
      (loginProtection as any).lockedError = lockedError;

      const error = await service.validateUser('admin', 'wrong').catch(e => e);

      expect(error).toBe('locked-error');
      expect(lockedError).toHaveBeenCalledWith('account', 900);
    });

    it('passes a lock refusal through untouched', async () => {
      const refusal = new Error('locked');
      loginProtection.assertAllowed.mockRejectedValueOnce(refusal);

      await expect(service.validateUser('admin', 'secret')).rejects.toBe(refusal);
      expect(usersService.findUserByName).not.toHaveBeenCalled();
    });

    it('clears the failure counter after a successful password login', async () => {
      usersService.findUserByName.mockResolvedValue(storedUser);
      (verifyPassword as Mock).mockResolvedValue(true);

      await service.validateUser('admin', 'secret');

      expect(loginProtection.recordSuccess).toHaveBeenCalledWith('admin');
      expect(loginProtection.recordFailure).not.toHaveBeenCalled();
    });

    it('counts a wrong sms code against the requesting address', async () => {
      smsService.checkValidCode.mockResolvedValue(false);

      await expect(service.loginBySmsCode('13800000000', '000000', context)).rejects.toMatchObject({ status: 400 });

      expect(loginProtection.assertAllowed).toHaveBeenCalledWith({ username: null, ip: '203.0.113.9' }, context.req);
      expect(loginProtection.recordFailure).toHaveBeenCalledWith({ username: null, ip: '203.0.113.9' }, 'wrong sms code', context.req);
    });

    it('reports a locked address instead of checking the sms code', async () => {
      const refusal = new Error('address locked');
      loginProtection.assertAllowed.mockRejectedValueOnce(refusal);

      await expect(service.loginBySmsCode('13800000000', '123456', context)).rejects.toBe(refusal);
      expect(smsService.checkValidCode).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('opens a password session and returns what the session service issues', async () => {
      await expect(service.login({ id: 'u1' }, context)).resolves.toEqual(issued);

      expect(authSessionService.issue).toHaveBeenCalledWith('u1', { ...context, methods: ['password'] });
    });
  });

  describe('loginBySmsCode', () => {
    it('rejects with code 11002 when the sms code is invalid', async () => {
      smsService.checkValidCode.mockResolvedValue(false);

      const error = await service.loginBySmsCode('13800000000', '000000', context).catch(e => e);

      expect(error).toBeInstanceOf(Error);
      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(error.getResponse()).toEqual({ message: '登录失败', code: 11002 });
      expect(usersService.getAndCreateByMobile).not.toHaveBeenCalled();
      expect(authSessionService.issue).not.toHaveBeenCalled();
    });

    it('issues a token for the user matching the mobile when the code is valid', async () => {
      smsService.checkValidCode.mockResolvedValue(true);
      usersService.getAndCreateByMobile.mockResolvedValue({ id: 'u2' });

      await expect(service.loginBySmsCode('13800000000', '123456', context)).resolves.toEqual(issued);
      expect(smsService.checkValidCode).toHaveBeenCalledWith('13800000000', SmsTypeEnum.Login, '123456');
      expect(usersService.getAndCreateByMobile).toHaveBeenCalledWith('13800000000');
      expect(authSessionService.issue).toHaveBeenCalledWith('u2', { ...context, methods: ['sms'] });
    });
  });

  describe('auth code login', () => {
    it('stores a generated code for 5 minutes', async () => {
      const code = await service.generateAuthCode('u1');

      expect(code).toEqual(expect.any(String));
      expect(cacheService.set).toHaveBeenCalledWith(`auth:${code}`, 'u1', 5 * 60);
    });

    it('reads a code once and deletes it afterwards', async () => {
      cacheService.get.mockResolvedValue('u1');

      await expect(service.getAndCheckAuthCode('abc')).resolves.toBe('u1');
      expect(cacheService.get).toHaveBeenCalledWith('auth:abc');
      expect(cacheService.del).toHaveBeenCalledWith('auth:abc');
    });

    it('rejects with code 11003 when the code is unknown or expired', async () => {
      cacheService.get.mockResolvedValue(undefined);

      const error = await service.loginByCode('expired', context).catch(e => e);

      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(error.getResponse()).toEqual({ message: '登录失败', code: 11003 });
      expect(authSessionService.issue).not.toHaveBeenCalled();
    });

    it('issues a token for the user the code was generated for', async () => {
      cacheService.get.mockResolvedValue('u9');
      usersService.findOne.mockResolvedValue({ id: 'u9' });

      await expect(service.loginByCode('abc', context)).resolves.toEqual(issued);
      expect(usersService.findOne).toHaveBeenCalledWith('u9');
      expect(authSessionService.issue).toHaveBeenCalledWith('u9', { ...context, methods: ['code'] });
    });
  });

  describe('weixin login', () => {
    it('issues a token for the user resolved from the weixin identity', async () => {
      usersService.getUserWithAppidAndCodeOfWeixin.mockResolvedValue({ id: 'u3' });

      await expect(service.loginByWeixin({ appid: 'wx1', code: 'c1' }, context)).resolves.toEqual(issued);
      expect(usersService.getUserWithAppidAndCodeOfWeixin).toHaveBeenCalledWith('wx1', 'c1');
      expect(authSessionService.issue).toHaveBeenCalledWith('u3', { ...context, methods: ['weixin'] });
    });

    it('issues a token for the user matching the mini program phone number', async () => {
      weixinMiniProgramService.getPhoneNumber.mockResolvedValue({ phoneNumber: '13900000000' });
      usersService.getAndCreateByMobile.mockResolvedValue({ id: 'u4' });

      await expect(service.loginByWeixinMobile({ appid: 'wx2', code: 'c2' }, context)).resolves.toEqual(issued);
      expect(weixinMiniProgramService.getPhoneNumber).toHaveBeenCalledWith('wx2', 'c2');
      expect(usersService.getAndCreateByMobile).toHaveBeenCalledWith('13900000000');
      expect(authSessionService.issue).toHaveBeenCalledWith('u4', { ...context, methods: ['weixin_mobile'] });
    });
  });

  describe('session delegation', () => {
    it('verifies tokens and token payloads through the session service', async () => {
      authSessionService.verifyAccessToken.mockResolvedValue({ id: 'u1', sessionId: 's1', authMode: 'cookie' });
      authSessionService.verifyPayload.mockResolvedValue({ id: 'u2', sessionId: 's2', authMode: 'bearer' });

      await expect(service.verifyAccessToken('token')).resolves.toEqual({ id: 'u1', sessionId: 's1', authMode: 'cookie' });
      await expect(service.verifyPayload({ sub: 'u2', sid: 's2' })).resolves.toEqual({ id: 'u2', sessionId: 's2', authMode: 'bearer' });
      expect(authSessionService.verifyAccessToken).toHaveBeenCalledWith('token');
      expect(authSessionService.verifyPayload).toHaveBeenCalledWith({ sub: 'u2', sid: 's2' });
    });

    it('revokes the current session on logout', async () => {
      const user = { id: 'u1', sessionId: 's1', authMode: 'cookie' as const };
      authSessionService.logout.mockResolvedValue(undefined);

      await service.logout(user, context);

      expect(authSessionService.logout).toHaveBeenCalledWith(user, context);
    });

    it('refreshes through the session service', async () => {
      authSessionService.refresh.mockResolvedValue(issued);

      await expect(service.refresh(context, 'refresh-1')).resolves.toEqual(issued);
      expect(authSessionService.refresh).toHaveBeenCalledWith({ ...context, refreshToken: 'refresh-1' });
    });
  });

  describe('reauthenticate', () => {
    it('hands the password to the session service for the current session', async () => {
      const user = { id: 'u1', sessionId: 's1', authMode: 'cookie' as const };

      await service.reauthenticate(user, 'secret', context);

      expect(authSessionService.reauthenticate).toHaveBeenCalledWith(user, 'secret', context);
    });
  });

  describe('changePassword', () => {
    const user = { id: 'u1', sessionId: 's1', authMode: 'cookie' as const, mustChangePassword: true };

    it('changes the password and lifts the hold on the current session only', async () => {
      await service.changePassword(user, 'old', 'Str0ng!new', context);

      expect(usersService.changePassword).toHaveBeenCalledWith('u1', 'old', 'Str0ng!new', context.req);
      expect(authSessionService.passwordChanged).toHaveBeenCalledWith('u1', 's1');
    });

    it('leaves the session untouched when the current password is wrong', async () => {
      usersService.changePassword.mockRejectedValue(new Error('wrong'));

      await expect(service.changePassword(user, 'wrong', 'Str0ng!new', context)).rejects.toThrow('wrong');

      expect(authSessionService.passwordChanged).not.toHaveBeenCalled();
    });
  });
});
