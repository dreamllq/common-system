import { HttpStatus } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { SettingService } from 'src/setting/setting.service';
import { SmsAliCloudService } from './sms.alicloud.service';
import { SmsService } from './sms.service';
import { SmsTypeEnum } from './types';

describe('SmsService', () => {
  let settingService: { getItems: Mock };
  let cacheService: { set: Mock; get: Mock; del: Mock };
  let smsAliCloudService: { sendCode: Mock };
  let service: SmsService;

  beforeEach(() => {
    settingService = { getItems: vi.fn() };
    cacheService = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    smsAliCloudService = { sendCode: vi.fn() };
    service = new SmsService(settingService as any, cacheService as any, smsAliCloudService as any);
  });

  describe('sendValidCode', () => {
    it('sends a six digit code and caches it for five minutes', async () => {
      vi.spyOn(service, 'sendCode').mockResolvedValue(undefined);

      await service.sendValidCode('13800000000', SmsTypeEnum.Login);

      expect(service.sendCode).toHaveBeenCalledWith('13800000000', expect.stringMatching(/^\d{6}$/));
      const code = (service.sendCode as Mock).mock.calls[0][1];
      expect(cacheService.set).toHaveBeenCalledWith(`sms:13800000000:login`, code, 5 * 60);
      expect(cacheService.del).toHaveBeenCalledWith(`sms:attempts:13800000000:login`);
    });
  });

  describe('checkValidCode', () => {
    it('accepts a matching code and consumes it', async () => {
      cacheService.get.mockImplementation(async (key: string) => (key.startsWith('sms:attempts:') ? '0' : '123456'));

      await expect(service.checkValidCode('13800000000', SmsTypeEnum.Login, '123456')).resolves.toBe(true);
      expect(cacheService.get).toHaveBeenCalledWith('sms:13800000000:login');
      expect(cacheService.del).toHaveBeenCalledWith('sms:13800000000:login');
    });

    it('rejects a wrong code and counts the failed attempt', async () => {
      cacheService.get.mockImplementation(async (key: string) => (key.startsWith('sms:attempts:') ? '0' : '123456'));

      await expect(service.checkValidCode('13800000000', SmsTypeEnum.Login, '000000')).resolves.toBe(false);
      expect(cacheService.set).toHaveBeenCalledWith('sms:attempts:13800000000:login', 1, 5 * 60);
      expect(cacheService.del).not.toHaveBeenCalled();
    });

    it('rejects when no code was issued for the mobile', async () => {
      cacheService.get.mockResolvedValue(undefined);

      await expect(service.checkValidCode('13800000000', SmsTypeEnum.Login, '123456')).resolves.toBe(false);
      expect(cacheService.del).not.toHaveBeenCalled();
    });

    it('blocks further attempts after five failures', async () => {
      cacheService.get.mockImplementation(async (key: string) => (key.startsWith('sms:attempts:') ? '5' : '123456'));

      const error = await service.checkValidCode('13800000000', SmsTypeEnum.Login, '123456').catch(e => e);

      expect(error.getStatus()).toBe(429);
      expect(error.getResponse()).toMatchObject({ code: 11004 });
    });
  });

  describe('sendCode', () => {
    it('sends through AliCloud when it is the configured platform', async () => {
      settingService.getItems.mockResolvedValue([{ value: 'aliyun' }]);

      await service.sendCode('13800000000', '123456');

      expect(settingService.getItems).toHaveBeenCalledWith(['SMS_PLATFORM']);
      expect(smsAliCloudService.sendCode).toHaveBeenCalledWith('13800000000', '123456');
    });

    it('does nothing when no sms platform is configured', async () => {
      settingService.getItems.mockResolvedValue([null]);

      await expect(service.sendCode('13800000000', '123456')).resolves.toBeUndefined();
      expect(smsAliCloudService.sendCode).not.toHaveBeenCalled();
    });
  });
});
