import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Mock } from 'vitest';
import { Logger } from '@nestjs/common';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { WeixinOfficialAccountOauthService } from './weixin-official-account-oauth.service';
import { WechatOAuthCacheStore, WECHAT_TOKEN_TTL_IN_SECONDS } from '../wechat-open-api/wechat-cache.store';
import { WechatOpenApiClient } from '../wechat-open-api/wechat-open-api.client';

vi.mock('../wechat-open-api/wechat-open-api.client', () => ({ WechatOpenApiClient: vi.fn() }));

const WechatOpenApiClientMock = WechatOpenApiClient as unknown as Mock;

describe('WeixinOfficialAccountOauthService', () => {
  let weixinService: { findByAppid: Mock };
  let cacheService: { set: Mock; get: Mock; del: Mock };
  let client: { getAuthorizeURL: Mock; getOAuthAccessToken: Mock; getSnsUserInfo: Mock };
  let service: WeixinOfficialAccountOauthService;

  beforeEach(() => {
    weixinService = { findByAppid: vi.fn().mockResolvedValue({ appid: 'wx1', appSecret: 'secret' }) };
    cacheService = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    client = { getAuthorizeURL: vi.fn(), getOAuthAccessToken: vi.fn(), getSnsUserInfo: vi.fn() };
    WechatOpenApiClientMock.mockReset();
    WechatOpenApiClientMock.mockImplementation(function () {
      return client;
    });
    service = new WeixinOfficialAccountOauthService(weixinService as any, cacheService as any);
  });

  it('creates the api client with an oauth token cache keyed by openid', async () => {
    await service.getClientByAppid('wx1');

    const [appid, appSecret, options] = WechatOpenApiClientMock.mock.calls[0];
    expect([appid, appSecret]).toEqual(['wx1', 'secret']);
    expect(options.oauthTokenStore).toBeInstanceOf(WechatOAuthCacheStore);

    await options.oauthTokenStore.set('o1', { access_token: 'oa' });

    expect(cacheService.set).toHaveBeenCalledWith(
      'weixin:wx1:oauth_openid:o1:official_account:access_token',
      JSON.stringify({ access_token: 'oa' }),
      WECHAT_TOKEN_TTL_IN_SECONDS
    );
  });

  it('builds the authorize urls for both scopes', async () => {
    client.getAuthorizeURL.mockImplementation((redirect, state, scope) => `${scope}:${redirect}:${state}`);

    await expect(service.snsUserInfoUrl('wx1', 'https://a.test/cb')).resolves.toBe('snsapi_userinfo:https://a.test/cb:userinfo');
    await expect(service.snsUserBaseUrl('wx1', 'https://a.test/cb')).resolves.toBe('snsapi_base:https://a.test/cb:base');
  });

  it('returns the openid and unionid of an authorized user without logging the token', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    client.getOAuthAccessToken.mockResolvedValue({
      data: { openid: 'o1', unionid: 'u1', access_token: 'secret-access-token', refresh_token: 'secret-refresh-token' },
      createAt: 1
    });

    await expect(service.getOpenidAndUnionidByCode('wx1', 'code')).resolves.toEqual({ openid: 'o1', unionid: 'u1' });

    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls.map(call => call[1]))).not.toContain('secret-access-token');
    expect(JSON.stringify(log.mock.calls.map(call => call[1]))).not.toContain('secret-refresh-token');
  });

  it('loads the user info of an authorized user', async () => {
    client.getSnsUserInfo.mockResolvedValue({ openid: 'o1', nickname: 'nick' });

    await expect(service.getUserInfoByOpenId('wx1', 'o1')).resolves.toEqual({ openid: 'o1', nickname: 'nick' });
    expect(client.getSnsUserInfo).toHaveBeenCalledWith('o1');
  });
});
