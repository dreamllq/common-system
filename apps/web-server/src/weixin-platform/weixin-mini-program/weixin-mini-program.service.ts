import { Injectable, Logger } from '@nestjs/common';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { createHmac } from 'crypto';
import { WECHAT_TOKEN_TTL_IN_SECONDS, WechatCacheStore } from '../wechat-open-api/wechat-cache.store';
import { WechatOpenApiClient } from '../wechat-open-api/wechat-open-api.client';

@Injectable()
export class WeixinMiniProgramService {
  private readonly logger = new Logger('WeixinMiniProgramService');
  constructor(
    private readonly weixinService: WeixinService,
    private readonly cacheService: CustomCacheService
  ) {}

  async getClientByAppid(appid) {
    const weixin = await this.weixinService.findByAppid(appid);
    return new WechatOpenApiClient(weixin.appid, weixin.appSecret, {
      tokenStore: new WechatCacheStore(this.cacheService, `weixin:${appid}:mp:access_token`, WECHAT_TOKEN_TTL_IN_SECONDS)
    });
  }

  async code2Session(appid, code): Promise<{openid: string, unionid?: string, session_key?: string}> {
    const client = await this.getClientByAppid(appid);
    const res = await client.code2Session(code);
    this.logger.log(`[code2Session] appid=${appid} openid=${res.openid} unionid=${res.unionid ? 'present' : 'absent'} session_key=${res.session_key ? 'present' : 'absent'}`);
    return res;
  }

  async getAccessToken(appid) {
    const client = await this.getClientByAppid(appid);
    return client.ensureAccessToken();
  }

  async getPhoneNumber(appid, code) : Promise<{phoneNumber:string}> {
    const client = await this.getClientByAppid(appid);
    const res = await client.post('/wxa/business/getuserphonenumber', { code });
    return res.phone_info;
  }

  async getUserEncryptKey(appid, openid, sessionKey) {
    const client = await this.getClientByAppid(appid);
    const opts = {
      openid: openid,
      signature: createHmac('sha256', sessionKey).update('').digest('hex'),
      sig_method: 'hmac_sha256'
    };
    this.logger.log(`[getUserEncryptKey] openid=${openid}`);
    this.logger.log(`[getUserEncryptKey] opts=${JSON.stringify({ ...opts, signature: 'present' })}`);
    const res = await client.post('/wxa/business/getuserencryptkey', opts);
    return res.key_info_list;
  }

  /**
   * 该接口用于获取小程序码，适用于需要的码数量较少的业务场景。通过该接口生成的小程序码，永久有效，有数量限制，详见获取小程序码。
   * https://developers.weixin.qq.com/miniprogram/dev/framework/open-ability/qr-code.html
   */
  async getQRCode(appid, path, {
    width = 430,
    auto_color = false,
    line_color = {
      'r': 0,
      'g': 0,
      'b': 0
    },
    is_hyaline = false
  }) {
    const client = await this.getClientByAppid(appid);
    return client.post('/wxa/getwxacode', {
      path,
      width,
      auto_color,
      line_color,
      is_hyaline
    });
  }
}
