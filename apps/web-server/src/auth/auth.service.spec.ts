import { HttpStatus } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { AuthService } from './auth.service';
import { SmsTypeEnum } from 'src/sms/types';
import { needsRehash, verifyPassword } from 'src/common/password-hash';

vi.mock('src/common/password-hash', () => ({
  hashPassword: vi.fn(async (plain: string) => `hashed(${plain})`),
  verifyPassword: vi.fn(),
  needsRehash: vi.fn(),
  isArgon2Hash: vi.fn(),
  sha256Hex: vi.fn()
}));

describe('AuthService', () => {
  let usersService: Record<string, Mock>;
  let jwtService: { sign: Mock; verify: Mock };
  let smsService: { checkValidCode: Mock };
  let cacheService: { set: Mock; get: Mock; del: Mock };
  let weixinMiniProgramService: { getPhoneNumber: Mock };
  let service: AuthService;

  beforeEach(() => {
    usersService = {
      findUserByName: vi.fn(),
      getAndCreateByMobile: vi.fn(),
      findOne: vi.fn(),
      getUserWithAppidAndCodeOfWeixin: vi.fn(),
      remove: vi.fn(),
      rehashPassword: vi.fn()
    };
    jwtService = { sign: vi.fn(() => 'signed-token'), verify: vi.fn() };
    smsService = { checkValidCode: vi.fn() };
    cacheService = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    weixinMiniProgramService = { getPhoneNumber: vi.fn() };
    service = new AuthService(
      usersService as any,
      jwtService as any,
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

  describe('login', () => {
    it('signs a token with the user id as subject', async () => {
      await expect(service.login({ id: 'u1', username: 'admin' })).resolves.toEqual({
        access_token: 'signed-token'
      });
      expect(jwtService.sign).toHaveBeenCalledWith({ sub: 'u1' });
    });
  });

  describe('loginBySmsCode', () => {
    it('rejects with code 11002 when the sms code is invalid', async () => {
      smsService.checkValidCode.mockResolvedValue(false);

      const error = await service.loginBySmsCode('13800000000', '000000').catch(e => e);

      expect(error).toBeInstanceOf(Error);
      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(error.getResponse()).toEqual({ message: '登录失败', code: 11002 });
      expect(usersService.getAndCreateByMobile).not.toHaveBeenCalled();
      expect(jwtService.sign).not.toHaveBeenCalled();
    });

    it('issues a token for the user matching the mobile when the code is valid', async () => {
      smsService.checkValidCode.mockResolvedValue(true);
      usersService.getAndCreateByMobile.mockResolvedValue({ id: 'u2' });

      await expect(service.loginBySmsCode('13800000000', '123456')).resolves.toEqual({
        access_token: 'signed-token'
      });
      expect(smsService.checkValidCode).toHaveBeenCalledWith('13800000000', SmsTypeEnum.Login, '123456');
      expect(usersService.getAndCreateByMobile).toHaveBeenCalledWith('13800000000');
      expect(jwtService.sign).toHaveBeenCalledWith({ sub: 'u2' });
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

      const error = await service.loginByCode('expired').catch(e => e);

      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(error.getResponse()).toEqual({ message: '登录失败', code: 11003 });
      expect(jwtService.sign).not.toHaveBeenCalled();
    });

    it('issues a token for the user the code was generated for', async () => {
      cacheService.get.mockResolvedValue('u9');
      usersService.findOne.mockResolvedValue({ id: 'u9' });

      await expect(service.loginByCode('abc')).resolves.toEqual({ access_token: 'signed-token' });
      expect(usersService.findOne).toHaveBeenCalledWith('u9');
      expect(jwtService.sign).toHaveBeenCalledWith({ sub: 'u9' });
    });
  });

  describe('weixin login', () => {
    it('issues a token for the user resolved from the weixin identity', async () => {
      usersService.getUserWithAppidAndCodeOfWeixin.mockResolvedValue({ id: 'u3' });

      await expect(service.loginByWeixin({ appid: 'wx1', code: 'c1' })).resolves.toEqual({
        access_token: 'signed-token'
      });
      expect(usersService.getUserWithAppidAndCodeOfWeixin).toHaveBeenCalledWith('wx1', 'c1');
      expect(jwtService.sign).toHaveBeenCalledWith({ sub: 'u3' });
    });

    it('issues a token for the user matching the mini program phone number', async () => {
      weixinMiniProgramService.getPhoneNumber.mockResolvedValue({ phoneNumber: '13900000000' });
      usersService.getAndCreateByMobile.mockResolvedValue({ id: 'u4' });

      await expect(service.loginByWeixinMobile({ appid: 'wx2', code: 'c2' })).resolves.toEqual({
        access_token: 'signed-token'
      });
      expect(weixinMiniProgramService.getPhoneNumber).toHaveBeenCalledWith('wx2', 'c2');
      expect(usersService.getAndCreateByMobile).toHaveBeenCalledWith('13900000000');
      expect(jwtService.sign).toHaveBeenCalledWith({ sub: 'u4' });
    });
  });

  describe('verify', () => {
    it('returns the decoded payload for a valid token', () => {
      jwtService.verify.mockReturnValue({ sub: 'u1', exp: 1 });

      expect(service.verify('token')).toEqual({ sub: 'u1', exp: 1 });
      expect(jwtService.verify).toHaveBeenCalledWith('token');
    });

    it('throws 401 for an invalid token', () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('jwt expired');
      });

      expect(() => service.verify('bad')).toThrow(
        expect.objectContaining({ status: HttpStatus.UNAUTHORIZED })
      );
    });
  });

  it('cancellation removes the user account', async () => {
    usersService.remove.mockResolvedValue(undefined);

    await service.cancellation('u1');

    expect(usersService.remove).toHaveBeenCalledWith('u1');
  });
});
