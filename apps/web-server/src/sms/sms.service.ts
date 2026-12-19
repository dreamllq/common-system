import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { SmsAliCloudService } from './sms.alicloud.service';
import { SettingService } from 'src/setting/setting.service';
import { SmsTypeEnum } from './types';

enum SmsPlatformEnum {
  AliCloud = 'aliyun'
}

const MAX_VERIFY_ATTEMPTS = 5;

@Injectable()
export class SmsService {
  private readonly logger = new Logger('SmsService');

  constructor(
    private readonly settingService: SettingService,
    private readonly cacheService: CustomCacheService,
    private readonly smsAliCloudService: SmsAliCloudService
  ) {}

  async sendCode(phone, code) {
    const items = await this.settingService.getItems(['SMS_PLATFORM']);

    const smsPlatform = items[0]?.value;

    if (smsPlatform === SmsPlatformEnum.AliCloud) {
      return this.smsAliCloudService.sendCode(phone, code);
    }
    this.logger.warn(`sms platform is not configured, code for ${phone} was not delivered`);
  }

  async sendValidCode(phone, type) {
    const digits = Array.from({ length: 6 }, () => randomInt(0, 10));
    const code = digits.join('');
    await this.sendCode(phone, code);
    await this.cacheService.set(`sms:${phone}:${type}`, code, 5 * 60);
    await this.cacheService.del(`sms:attempts:${phone}:${type}`);
  }

  async checkValidCode(phone, type: SmsTypeEnum, code) {
    const attemptsKey = `sms:attempts:${phone}:${type}`;
    const attempts = Number(await this.cacheService.get(attemptsKey)) || 0;
    if (attempts >= MAX_VERIFY_ATTEMPTS) {
      throw new HttpException({
        message: '验证码错误次数过多，请重新获取',
        code: 11004
      }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const cacheCode = await this.cacheService.get(`sms:${phone}:${type}`);
    const check = cacheCode !== null && cacheCode !== undefined && cacheCode === code;
    if (check === true) {
      await this.cacheService.del(`sms:${phone}:${type}`);
      await this.cacheService.del(attemptsKey);
      return true;
    }

    await this.cacheService.set(attemptsKey, attempts + 1, 5 * 60);
    return false;
  }
}
