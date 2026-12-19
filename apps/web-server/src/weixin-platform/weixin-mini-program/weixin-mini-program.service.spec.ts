import { HttpStatus } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import { WeixinOfficialAccountConfigService } from 'src/weixin/weixin-official-account-config/weixin-official-account-config.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { WeixinMiniProgramService } from './weixin-mini-program.service';

import WechatAPI from 'co-wechat-api';

vi.mock('co-wechat-api', () => ({ default: vi.fn() }));

const WechatAPIMock = WechatAPI as Mock;

describe('WeixinMiniProgramService', () => {
  let weixinService: { findByAppid: Mock };
  let weixinOfficialAccountConfigService: {};
  let cacheService: { set: Mock; get: Mock; del: Mock };
  let client: { ensureAccessToken: Mock; request: Mock; code2Session: Mock };
  let service: WeixinMiniProgramService;

  beforeEach(() => {
    weixinService = { findByAppid: vi.fn() };
    weixinOfficialAccountConfigService = {};
    cacheService = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    client = { ensureAccessToken: vi.fn(), request: vi.fn(), code2Session: vi.fn() };
    WechatAPIMock.mockReset();
    WechatAPIMock.mockImplementation(function () {
      return client;
    });
    service = new WeixinMiniProgramService(
      weixinService as any,
      weixinOfficialAccountConfigService as any,
      cacheService as any
    );
  });

  describe('token cache', () => {
    it('stores values as json with a ttl', async () => {
      await service.set('key', { accessToken: 'at' }, 60);

      expect(cacheService.set).toHaveBeenCalledWith('key', JSON.stringify({ accessToken: 'at' }), 60);
    });

    it('parses cached json', async () => {
      cacheService.get.mockResolvedValue(JSON.stringify({ accessToken: 'at' }));

      await expect(service.get('key')).resolves.toEqual({ accessToken: 'at' });
    });

    it('returns undefined for a missing or unparsable value', async () => {
      cacheService.get.mockResolvedValueOnce(undefined);
      cacheService.get.mockResolvedValueOnce('not json');

      await expect(service.get('key')).resolves.toBeUndefined();
      await expect(service.get('key')).resolves.toBeUndefined();
    });
  });

  describe('getClientByAppid', () => {
    it('creates the sdk client with the app credentials and a two hour token cache', async () => {
      weixinService.findByAppid.mockResolvedValue({ appid: 'wx1', appSecret: 'secret' });
      cacheService.get.mockResolvedValue(JSON.stringify({ accessToken: 'cached' }));

      await service.getClientByAppid('wx1');

      const [appid, appSecret, getToken, setToken] = WechatAPIMock.mock.calls[0];
      expect(appid).toBe('wx1');
      expect(appSecret).toBe('secret');

      await expect(getToken()).resolves.toEqual({ accessToken: 'cached' });
      expect(cacheService.get).toHaveBeenCalledWith('weixin:wx1:mp:access_token');

      await setToken({ accessToken: 'fresh' });
      expect(cacheService.set).toHaveBeenCalledWith(
        'weixin:wx1:mp:access_token',
        JSON.stringify({ accessToken: 'fresh' }),
        60 * 60 * 2
      );
    });
  });

  describe('code2Session', () => {
    it('returns the session exchanged from the login code', async () => {
      weixinService.findByAppid.mockResolvedValue({ appid: 'wx1', appSecret: 'secret' });
      client.code2Session.mockResolvedValue({ openid: 'o1', unionid: 'u1', session_key: 'sk' });

      await expect(service.code2Session('wx1', 'code')).resolves.toEqual({
        openid: 'o1',
        unionid: 'u1',
        session_key: 'sk'
      });
      expect(client.code2Session).toHaveBeenCalledWith('code');
    });
  });

  describe('getPhoneNumber', () => {
    beforeEach(() => {
      weixinService.findByAppid.mockResolvedValue({ appid: 'wx1', appSecret: 'secret' });
      client.ensureAccessToken.mockResolvedValue({ accessToken: 'at' });
    });

    it('returns the phone info of the mini program user', async () => {
      client.request.mockResolvedValue({
        errcode: 0,
        phone_info: { phoneNumber: '13800000000', purePhoneNumber: '13800000000' }
      });

      await expect(service.getPhoneNumber('wx1', 'code')).resolves.toEqual({
        phoneNumber: '13800000000',
        purePhoneNumber: '13800000000'
      });

      const [url, options] = client.request.mock.calls[0];
      expect(url).toBe('https://api.weixin.qq.com/wxa/business/getuserphonenumber?access_token=at');
      expect(options.data).toBe(JSON.stringify({ code: 'code' }));
      expect(options.method).toBe('POST');
    });

    it('throws the weixin error when the code is invalid', async () => {
      client.request.mockResolvedValue({ errcode: 40029, errmsg: 'invalid code' });

      const error = await service.getPhoneNumber('wx1', 'code').catch(e => e);

      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(error.getResponse()).toEqual({ message: 'invalid code', code: '9140029' });
    });
  });

  it('requests a mini program qr code for a path', async () => {
    weixinService.findByAppid.mockResolvedValue({ appid: 'wx1', appSecret: 'secret' });
    client.ensureAccessToken.mockResolvedValue({ accessToken: 'at' });
    client.request.mockResolvedValue({ errcode: 0, contentType: 'image/png', buffer: Buffer.from('png') });

    await expect(service.getQRCode('wx1', 'pages/index/index', {})).resolves.toEqual({
      contentType: 'image/png',
      buffer: Buffer.from('png')
    });

    const [url, options] = client.request.mock.calls[0];
    expect(url).toBe('https://api.weixin.qq.com/wxa/getwxacode?access_token=at');
    expect(JSON.parse(options.data)).toMatchObject({ path: 'pages/index/index', width: 430 });
  });
});
