import { Controller, HttpCode, Module, Post, Req, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Request, Response } from 'express';
import { createCipheriv, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { WechatPayClientFactory } from '../wechat-pay/wechat-pay-client.factory';
import { WechatPayClient } from '../wechat-pay/wechat-pay.client';
import { WeixinPayNotifyMiddleware, type WeixinPayNotifyRequest } from './weixin-pay-notify.middleware';

const API_V3_KEY = 'e2e-only-apiv3-key-0123456789abc';
const PLATFORM_SERIAL = 'PUB_KEY_ID_011470939285';

let platformPrivateKey: string;
let platformPublicKey: string;
let merchantPrivateKey: string;
let captured: unknown;

@Controller('weixin-platform/pay-center/notify')
class NotifyProbeController {
  @HttpCode(200)
  @Post('commonPay/:appid/:mchid')
  commonPay(@Req() req: WeixinPayNotifyRequest, @Req() raw: Request) {
    captured = { notification: req.wechatPayNotification, body: raw.body };
    return { code: 'SUCCESS', message: '成功' };
  }
}

@Module({
  controllers: [NotifyProbeController],
  providers: [
    WeixinPayNotifyMiddleware,
    { provide: WechatPayClientFactory, useValue: { create: vi.fn() } }
  ]
})
class NotifyProbeModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(WeixinPayNotifyMiddleware).forRoutes(NotifyProbeController);
  }
}

describe('WeixinPayNotifyMiddleware over http', () => {
  let app: NestExpressApplication;
  let base: string;
  let createClient: Mock;

  const signedNotification = (event: Record<string, unknown>, ageSeconds = 0) => {
    const nonce = randomBytes(6).toString('hex');
    const cipher = createCipheriv('aes-256-gcm', Buffer.from(API_V3_KEY), Buffer.from(nonce, 'utf8'));
    cipher.setAAD(Buffer.from('transaction'));
    const encrypted = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(event))), cipher.final(), cipher.getAuthTag()]);
    const body = JSON.stringify({
      id: 'EV-1',
      create_time: '2015-05-20T13:29:35Z',
      resource_type: 'encrypt-resource',
      event_type: 'TRANSACTION.SUCCESS',
      summary: '支付成功',
      resource: { algorithm: 'AEAD_AES_256_GCM', ciphertext: encrypted.toString('base64'), nonce, associated_data: 'transaction' }
    });
    const timestamp = String(Math.floor(Date.now() / 1000) - ageSeconds);
    const signature = sign('RSA-SHA256', Buffer.from(`${timestamp}\nnotify-nonce\n${body}\n`), createPrivateKey(platformPrivateKey)).toString('base64');
    return {
      data: body,
      headers: {
        'Content-Type': 'application/json',
        'Wechatpay-Timestamp': timestamp,
        'Wechatpay-Nonce': 'notify-nonce',
        'Wechatpay-Serial': PLATFORM_SERIAL,
        'Wechatpay-Signature': signature
      }
    };
  };

  beforeAll(async () => {
    const platform = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
    const merchant = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
    platformPrivateKey = platform.privateKey;
    platformPublicKey = platform.publicKey;
    merchantPrivateKey = merchant.privateKey;

    const module: TestingModule = await Test.createTestingModule({ imports: [NotifyProbeModule] }).compile();
    createClient = module.get(WechatPayClientFactory).create as Mock;
    app = module.createNestApplication<NestExpressApplication>({ logger: false, rawBody: true });
    app.setGlobalPrefix('api');
    await app.init();
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    captured = undefined;
    createClient.mockReset();
    createClient.mockResolvedValue(
      new WechatPayClient({
        mchid: '1900009191',
        serialNo: 'SERIAL-1',
        privateKey: merchantPrivateKey,
        apiV3Key: API_V3_KEY,
        platformSerial: PLATFORM_SERIAL,
        platformPublicKey
      })
    );
  });

  const notify = (payload: { data: string; headers: Record<string, string> }, mchid = '1900009191') =>
    fetch(`${base}/api/weixin-platform/pay-center/notify/commonPay/wx-app/${mchid}`, { method: 'POST', headers: payload.headers, body: payload.data });

  it('verifies a signed notification, decrypts it and answers with the success code', async () => {
    const transaction = { mchid: '1900009191', out_trade_no: 'ORDER-1', trade_state: 'SUCCESS', amount: { total: 100 } };
    const response = await notify(signedNotification(transaction));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ code: 'SUCCESS', message: '成功' });
    expect(createClient).toHaveBeenCalledWith('1900009191');
    expect(captured).toEqual({
      notification: {
        id: 'EV-1',
        createTime: '2015-05-20T13:29:35Z',
        eventType: 'TRANSACTION.SUCCESS',
        resourceType: 'encrypt-resource',
        summary: '支付成功',
        resource: transaction
      },
      body: expect.any(Object)
    });
  });

  it('answers 401 with a failure code so that wechat retries nothing', async () => {
    const payload = signedNotification({ trade_state: 'SUCCESS' });
    payload.headers['Wechatpay-Signature'] = sign('RSA-SHA256', Buffer.from('forged'), createPrivateKey(platformPrivateKey)).toString('base64');

    const response = await notify(payload);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ code: 'FAIL', message: '验签失败' });
    expect(captured).toBeUndefined();
  });

  it('rejects a replayed notification', async () => {
    const response = await notify(signedNotification({ trade_state: 'SUCCESS' }, 5 * 60 + 1));

    expect(response.status).toBe(401);
    expect(captured).toBeUndefined();
  });

  it('answers 503 without leaking details when the merchant is not ready', async () => {
    createClient.mockRejectedValue(new Error('密钥文件 gone'));

    const response = await notify(signedNotification({ trade_state: 'SUCCESS' }), 'not-configured');

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: 'FAIL', message: '商户号尚未就绪' });
  });

  it('answers 400 when the resource cannot be decrypted', async () => {
    const payload = signedNotification({ trade_state: 'SUCCESS' });
    const parsed = JSON.parse(payload.data);
    parsed.resource.ciphertext = Buffer.from('not-encrypted').toString('base64');
    const body = JSON.stringify(parsed);
    payload.data = body;
    payload.headers['Wechatpay-Signature'] = sign(
      'RSA-SHA256',
      Buffer.from(`${payload.headers['Wechatpay-Timestamp']}\nnotify-nonce\n${body}\n`),
      createPrivateKey(platformPrivateKey)
    ).toString('base64');

    const response = await notify(payload);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: 'FAIL', message: '通知解密失败' });
  });
});
