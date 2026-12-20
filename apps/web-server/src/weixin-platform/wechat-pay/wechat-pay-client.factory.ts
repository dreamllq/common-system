import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { FileService } from 'src/file/file.service';
import { WeixinPayService } from 'src/weixin/weixin-pay/weixin-pay.service';
import { WechatPayClient } from './wechat-pay.client';

const REQUIRED_FIELDS = ['apiV3Key', 'serialNo', 'privateKey', 'platformSerial', 'platformPublicKey'] as const;

export const WECHAT_PAY_CREDENTIALS_INCOMPLETE = 'WECHAT_PAY_CREDENTIALS_INCOMPLETE';
export const WECHAT_PAY_MERCHANT_UNKNOWN = 'WECHAT_PAY_MERCHANT_UNKNOWN';
export const WECHAT_PAY_KEY_FILE_MISSING = 'WECHAT_PAY_KEY_FILE_MISSING';

@Injectable()
export class WechatPayClientFactory {
  constructor(
    private readonly weixinPayService: WeixinPayService,
    private readonly fileService: FileService
  ) {}

  async create(mchid: string): Promise<WechatPayClient> {
    return (await this.load(mchid)).client;
  }

  async load(mchid: string): Promise<{ client: WechatPayClient; notifyUrl: string }> {
    const pay = await this.weixinPayService.findOneByMchid(mchid);
    if (!pay) {
      throw new NotFoundException({ message: `未找到商户号 ${mchid} 的支付配置`, code: WECHAT_PAY_MERCHANT_UNKNOWN });
    }
    const missing = REQUIRED_FIELDS.filter(field => !pay[field]);
    if (missing.length > 0) {
      throw new BadRequestException({ message: `商户号 ${mchid} 缺少 API v3 凭证: ${missing.join(', ')}`, code: WECHAT_PAY_CREDENTIALS_INCOMPLETE });
    }
    const [privateKey, platformPublicKey] = await Promise.all([this.readKeyFile(pay.privateKey), this.readKeyFile(pay.platformPublicKey)]);
    const client = new WechatPayClient({
      mchid: pay.mchid,
      serialNo: pay.serialNo,
      privateKey,
      apiV3Key: pay.apiV3Key,
      platformSerial: pay.platformSerial,
      platformPublicKey
    });
    return { client, notifyUrl: pay.notifyUrl };
  }

  private async readKeyFile(fileId: string): Promise<string> {
    const file = await this.fileService.findOne(fileId, { relations: { content: true } });
    if (!file?.content) {
      throw new NotFoundException({ message: `密钥文件 ${fileId} 不存在`, code: WECHAT_PAY_KEY_FILE_MISSING });
    }
    return file.content.buffer.toString('utf8');
  }
}
