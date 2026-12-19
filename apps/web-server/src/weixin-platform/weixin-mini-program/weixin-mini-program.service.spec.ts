import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Mock } from 'vitest';
import { createHmac } from 'crypto';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { WeixinMiniProgramService } from './weixin-mini-program.service';
import { WechatOpenApiClient } from '../wechat-open-api/wechat-open-api.client';
import { WECHAT_TOKEN_TTL_IN_SECONDS, WechatCacheStore } from '../wechat-open-api/wechat-cache.store';

vi.mock('../wechat-open-api/wechat-open-api.client', () => ({ WechatOpenApiClient: vi.fn() }));

const WechatOpenApiClientMock = WechatOpenApiClient as unknown as Mock;

describe('WeixinMiniProgramService', () => {
  let weixinService: { findByAppid: Mock };
  let cacheService: { set: Mock; get: Mock; del: Mock };
  let client: { ensureAccessToken: Mock; post: Mock; code2Session: Mock };
  let service: WeixinMiniProgramService;

  beforeEach(() => {
    weixinService = { findByAppid: vi.fn().mockResolvedValue({ appid: 'wx1', appSecret: 'secret' }) };
    cacheService = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    client = { ensureAccessToken: vi.fn(), post: vi.fn(), code2Session: vi.fn() };
    WechatOpenApiClientMock.mockReset();
    WechatOpenApiClientMock.mockImplementation(function () {
      return client;
    });
    service = new WeixinMiniProgramService(weixinService as any, cacheService as any);
  });

  describe('getClientByAppid', () => {
    it('creates the api client with the app credentials and a two hour token cache', async () => {
      cacheService.get.mockResolvedValue(JSON.stringify({ accessToken: 'cached' }));

      await service.getClientByAppid('wx1');

      const [appid, appSecret, options] = WechatOpenApiClientMock.mock.calls[0];
      expect(appid).toBe('wx1');
      expect(appSecret).toBe('secret');
      expect(options.tokenStore).toBeInstanceOf(WechatCacheStore);

      await expect(options.tokenStore.get()).resolves.toEqual({ accessToken: 'cached' });
      expect(cacheService.get).toHaveBeenCalledWith('weixin:wx1:mp:access_token');

      await options.tokenStore.set({ accessToken: 'fresh' });
      expect(cacheService.set).toHaveBeenCalledWith(
        'weixin:wx1:mp:access_token',
        JSON.stringify({ accessToken: 'fresh' }),
        WECHAT_TOKEN_TTL_IN_SECONDS
      );
    });
  });

  describe('code2Session', () => {
    it('returns the session exchanged from the login code', async () => {
      client.code2Session.mockResolvedValue({ openid: 'o1', unionid: 'u1', session_key: 'sk' });

      await expect(service.code2Session('wx1', 'code')).resolves.toEqual({
        openid: 'o1',
        unionid: 'u1',
        session_key: 'sk'
      });
      expect(client.code2Session).toHaveBeenCalledWith('code');
    });
  });

  it('returns the mini program access token', async () => {
    client.ensureAccessToken.mockResolvedValue({ accessToken: 'at', expireTime: 1 });

    await expect(service.getAccessToken('wx1')).resolves.toEqual({ accessToken: 'at', expireTime: 1 });
  });

  describe('getPhoneNumber', () => {
    it('returns the phone info of the mini program user', async () => {
      client.post.mockResolvedValue({ errcode: 0, phone_info: { phoneNumber: '13800000000', purePhoneNumber: '13800000000' } });

      await expect(service.getPhoneNumber('wx1', 'code')).resolves.toEqual({
        phoneNumber: '13800000000',
        purePhoneNumber: '13800000000'
      });
      expect(client.post).toHaveBeenCalledWith('/wxa/business/getuserphonenumber', { code: 'code' });
    });
  });

  it('signs the encrypt key request with an hmac of the session key', async () => {
    client.post.mockResolvedValue({ errcode: 0, key_info_list: [{ iv: 'iv', encrypted_key: 'ek', version: 1 }] });
    const sessionKey = 'session-key';

    await expect(service.getUserEncryptKey('wx1', 'o1', sessionKey)).resolves.toEqual([{ iv: 'iv', encrypted_key: 'ek', version: 1 }]);

    const [path, body] = client.post.mock.calls[0];
    expect(path).toBe('/wxa/business/getuserencryptkey');
    expect(body).toEqual({
      openid: 'o1',
      sig_method: 'hmac_sha256',
      signature: createHmac('sha256', Buffer.from(sessionKey, 'utf8')).update('').digest('hex')
    });
  });

  it('requests a mini program qr code for a path', async () => {
    client.post.mockResolvedValue({ contentType: 'image/png', buffer: Buffer.from('png') });

    await expect(service.getQRCode('wx1', 'pages/index/index', {})).resolves.toEqual({
      contentType: 'image/png',
      buffer: Buffer.from('png')
    });
    expect(client.post).toHaveBeenCalledWith('/wxa/getwxacode', {
      path: 'pages/index/index',
      width: 430,
      auto_color: false,
      line_color: { r: 0, g: 0, b: 0 },
      is_hyaline: false
    });
  });

  it('passes qr code options through', async () => {
    client.post.mockResolvedValue({ contentType: 'image/jpeg', buffer: Buffer.from('jpg') });

    await service.getQRCode('wx1', 'pages/index/index', { width: 280, auto_color: true, is_hyaline: true });

    expect(client.post.mock.calls[0][1]).toMatchObject({ width: 280, auto_color: true, is_hyaline: true });
  });
});
