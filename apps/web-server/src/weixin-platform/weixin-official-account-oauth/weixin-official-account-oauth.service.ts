import { Injectable, Logger } from '@nestjs/common';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { WECHAT_TOKEN_TTL_IN_SECONDS, WechatOAuthCacheStore } from '../wechat-open-api/wechat-cache.store';
import { WechatOpenApiClient } from '../wechat-open-api/wechat-open-api.client';

@Injectable()
export class WeixinOfficialAccountOauthService {
  private readonly logger = new Logger('WeixinOfficialAccountOauthService');
  constructor(
    private readonly weixinService: WeixinService,
    private readonly cacheService: CustomCacheService
  ) {}

  async getClientByAppid(appid) {
    const weixin = await this.weixinService.findByAppid(appid);
    return new WechatOpenApiClient(weixin.appid, weixin.appSecret, {
      oauthTokenStore: new WechatOAuthCacheStore(this.cacheService, `weixin:${appid}:oauth_openid`, WECHAT_TOKEN_TTL_IN_SECONDS)
    });
  }

  async snsUserInfoUrl(appid, redirectUrl) {
    const client = await this.getClientByAppid(appid);
    return client.getAuthorizeURL(redirectUrl, 'userinfo', 'snsapi_userinfo');
  }

  async snsUserBaseUrl(appid, redirectUrl) {
    const client = await this.getClientByAppid(appid);
    return client.getAuthorizeURL(redirectUrl, 'base', 'snsapi_base');
  }

  async getOpenidAndUnionidByCode(appid, code) {
    const client = await this.getClientByAppid(appid);
    const token = await client.getOAuthAccessToken(code);
    this.logger.log(`[getOpenidAndUnionidByCode] appid=${appid} openid=${token.data.openid} unionid=${token.data.unionid ? 'present' : 'absent'}`);
    const { unionid, openid } = token.data;
    return {
      unionid,
      openid
    };
  }

  async getUserInfoByOpenId(appid, openid) {
    const client = await this.getClientByAppid(appid);
    return client.getSnsUserInfo(openid);
  }
}
