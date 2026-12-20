import { Injectable } from '@nestjs/common';
import { WechatPayClientFactory } from '../wechat-pay/wechat-pay-client.factory';
import { WeixinPayCenterGetPayParamsDto } from './dtos/get-pay-params.dto';

@Injectable()
export class WeixinPayCenterService {
  constructor(private readonly clientFactory: WechatPayClientFactory) {}

  async getPayParams(appid: string, mchid: string, options: WeixinPayCenterGetPayParamsDto) {
    const { client, notifyUrl } = await this.clientFactory.load(mchid);
    const prepayId = await client.prepayJsapi({
      appid,
      description: options.description,
      outTradeNo: options.out_trade_no,
      notifyUrl: options.notify_url ?? notifyUrl,
      total: options.total,
      openid: options.openid,
      attach: options.attach
    });
    return client.createPayParams(appid, prepayId);
  }
}
