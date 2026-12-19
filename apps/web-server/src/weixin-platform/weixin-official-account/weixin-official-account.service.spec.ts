import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Mock } from 'vitest';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { WeixinOfficialAccountService } from './weixin-official-account.service';
import { WechatCacheStore, WECHAT_TOKEN_TTL_IN_SECONDS } from '../wechat-open-api/wechat-cache.store';
import { WechatOpenApiClient } from '../wechat-open-api/wechat-open-api.client';

vi.mock('../wechat-open-api/wechat-open-api.client', () => ({ WechatOpenApiClient: vi.fn() }));

const WechatOpenApiClientMock = WechatOpenApiClient as unknown as Mock;

describe('WeixinOfficialAccountService', () => {
  let weixinService: { findByAppid: Mock };
  let cacheService: { set: Mock; get: Mock; del: Mock };
  let client: Record<string, Mock>;
  let service: WeixinOfficialAccountService;

  beforeEach(() => {
    weixinService = { findByAppid: vi.fn().mockResolvedValue({ appid: 'wx1', appSecret: 'secret' }) };
    cacheService = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    client = { ensureAccessToken: vi.fn(), getJsConfig: vi.fn(), getAllPrivateTemplate: vi.fn(), delPrivateTemplate: vi.fn(), sendTemplate: vi.fn() };
    WechatOpenApiClientMock.mockReset();
    WechatOpenApiClientMock.mockImplementation(function () {
      return client;
    });
    service = new WeixinOfficialAccountService(weixinService as any, cacheService as any);
  });

  it('creates the api client with a token and a js ticket cache', async () => {
    await service.getClientByAppid('wx1');

    const [appid, appSecret, options] = WechatOpenApiClientMock.mock.calls[0];
    expect([appid, appSecret]).toEqual(['wx1', 'secret']);
    expect(options.tokenStore).toBeInstanceOf(WechatCacheStore);
    expect(options.ticketStore).toBeInstanceOf(WechatCacheStore);

    await options.tokenStore.set({ accessToken: 'at' });
    await options.ticketStore.set({ ticket: 't' });

    expect(cacheService.set.mock.calls).toEqual([
      ['weixin:wx1:official_account:access_token', JSON.stringify({ accessToken: 'at' }), WECHAT_TOKEN_TTL_IN_SECONDS],
      ['weixin:wx1:official_account:jsapi_ticket', JSON.stringify({ ticket: 't' }), WECHAT_TOKEN_TTL_IN_SECONDS]
    ]);
  });

  it('returns the account access token', async () => {
    client.ensureAccessToken.mockResolvedValue({ accessToken: 'at', expireTime: 1 });

    await expect(service.getAccessToken('wx1')).resolves.toEqual({ accessToken: 'at', expireTime: 1 });
  });

  it('signs the js sdk config for a page', async () => {
    client.getJsConfig.mockResolvedValue({ appId: 'wx1', signature: 'sig' });
    const input = { debug: false, url: 'https://a.test/page', jsApiList: ['scanQRCode'] };

    await expect(service.getJssdkSignature('wx1', input)).resolves.toEqual({ appId: 'wx1', signature: 'sig' });
    expect(client.getJsConfig).toHaveBeenCalledWith(input);
  });

  it('lists, deletes and sends templates', async () => {
    client.getAllPrivateTemplate.mockResolvedValue({ template_list: [] });
    client.delPrivateTemplate.mockResolvedValue({ errcode: 0 });
    client.sendTemplate.mockResolvedValue({ errcode: 0, msgid: 'm1' });

    await expect(service.getAllPrivateTemplate('wx1')).resolves.toEqual({ template_list: [] });
    await expect(service.delPrivateTemplate('wx1', 'tpl')).resolves.toEqual({ errcode: 0 });
    await expect(service.sendTemplate('wx1', { openId: 'o1', templateId: 'tpl', data: { a: { value: '1' } } })).resolves.toEqual({ errcode: 0, msgid: 'm1' });

    expect(client.delPrivateTemplate).toHaveBeenCalledWith('tpl');
    expect(client.sendTemplate).toHaveBeenCalledWith('o1', 'tpl', '', undefined, { a: { value: '1' } });
  });
});
