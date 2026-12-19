import { Injectable } from '@nestjs/common';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { WECHAT_TOKEN_TTL_IN_SECONDS, WechatCacheStore } from '../wechat-open-api/wechat-cache.store';
import { WechatOpenApiClient } from '../wechat-open-api/wechat-open-api.client';

@Injectable()
export class WeixinOfficialAccountService {
  constructor(
    private readonly weixinService: WeixinService,
    private readonly cacheService: CustomCacheService
  ) {}

  async getClientByAppid(appid) {
    const weixin = await this.weixinService.findByAppid(appid);
    return new WechatOpenApiClient(weixin.appid, weixin.appSecret, {
      tokenStore: new WechatCacheStore(this.cacheService, `weixin:${appid}:official_account:access_token`, WECHAT_TOKEN_TTL_IN_SECONDS),
      ticketStore: new WechatCacheStore(this.cacheService, `weixin:${appid}:official_account:jsapi_ticket`, WECHAT_TOKEN_TTL_IN_SECONDS)
    });
  }

  async getAccessToken(appid) {
    const client = await this.getClientByAppid(appid);
    return client.ensureAccessToken();
  }

  async getJssdkSignature(appid, { debug, url, jsApiList }) {
    const client = await this.getClientByAppid(appid);
    return client.getJsConfig({
      debug,
      url,
      jsApiList
    });
  }

  async getAllPrivateTemplate(appid) {
    const client = await this.getClientByAppid(appid);
    return client.getAllPrivateTemplate();
  }

  async delPrivateTemplate(appid, templateId) {
    const client = await this.getClientByAppid(appid);
    return client.delPrivateTemplate(templateId);
  }

  async sendTemplate(appid, sendTemplateDto) {
    const client = await this.getClientByAppid(appid);
    return client.sendTemplate(sendTemplateDto.openId, sendTemplateDto.templateId, '', undefined, sendTemplateDto.data);
  }
}
