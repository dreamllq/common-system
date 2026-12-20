import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { generateKeyPairSync } from 'crypto';
import { WechatPayClientFactory } from './wechat-pay-client.factory';
import { WechatPayClient } from './wechat-pay.client';

const generatePemPair = () =>
  generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

describe('WechatPayClientFactory', () => {
  let keys: { publicKey: string; privateKey: string };
  let weixinPayService: { findOneByMchid: Mock };
  let fileService: { findOne: Mock };
  let factory: WechatPayClientFactory;

  const config = {
    id: 'p1',
    mchid: '1900009191',
    notifyUrl: 'https://a.test/notify',
    apiV3Key: 'e2e-only-apiv3-key-0123456789abc',
    serialNo: 'SERIAL-1',
    privateKey: 'file-private',
    platformSerial: 'PUB_KEY_ID_1',
    platformPublicKey: 'file-platform'
  };

  beforeAll(() => {
    keys = generatePemPair();
  });

  const setup = () => {
    weixinPayService = { findOneByMchid: vi.fn().mockResolvedValue(config) };
    fileService = {
      findOne: vi.fn(async (id: string) => ({ id, content: { buffer: Buffer.from(id === 'file-private' ? keys.privateKey : keys.publicKey) } }))
    };
    factory = new WechatPayClientFactory(weixinPayService as any, fileService as any);
  };

  it('builds a client from the merchant config and the key files it references', async () => {
    setup();

    const loaded = await factory.load('1900009191');

    expect(loaded.client).toBeInstanceOf(WechatPayClient);
    expect(loaded.notifyUrl).toBe('https://a.test/notify');
    expect(weixinPayService.findOneByMchid).toHaveBeenCalledWith('1900009191');
    expect(fileService.findOne).toHaveBeenCalledWith('file-private', { relations: { content: true } });
    expect(fileService.findOne).toHaveBeenCalledWith('file-platform', { relations: { content: true } });
    expect(loaded.client.credentials).toMatchObject({ mchid: '1900009191', serialNo: 'SERIAL-1', platformSerial: 'PUB_KEY_ID_1' });
    expect((await factory.create('1900009191'))).toBeInstanceOf(WechatPayClient);
  });

  it('rejects an unknown merchant with a 404', async () => {
    setup();
    weixinPayService.findOneByMchid.mockResolvedValue(null);

    const error = await factory.create('404').catch(e => e);

    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toEqual({ message: '未找到商户号 404 的支付配置', code: 'WECHAT_PAY_MERCHANT_UNKNOWN' });
    expect(fileService.findOne).not.toHaveBeenCalled();
  });

  it('rejects a merchant without v3 credentials with a 400 naming the missing fields', async () => {
    setup();
    weixinPayService.findOneByMchid.mockResolvedValue({ ...config, apiV3Key: '', platformPublicKey: undefined });

    const error = await factory.create('1900009191').catch(e => e);

    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toEqual({
      message: '商户号 1900009191 缺少 API v3 凭证: apiV3Key, platformPublicKey',
      code: 'WECHAT_PAY_CREDENTIALS_INCOMPLETE'
    });
    expect(fileService.findOne).not.toHaveBeenCalled();
  });

  it('rejects a config whose key file is gone with a 404', async () => {
    setup();
    fileService.findOne.mockResolvedValue(null);

    const error = await factory.create('1900009191').catch(e => e);

    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toEqual({ message: '密钥文件 file-private 不存在', code: 'WECHAT_PAY_KEY_FILE_MISSING' });
  });
});
