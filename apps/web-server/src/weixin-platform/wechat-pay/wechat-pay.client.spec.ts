import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { createCipheriv, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'crypto';
import type { WechatPayClient, WechatPayCredentials, WechatPayHttpResponse, WechatPayHttp } from './wechat-pay.client';
import { WechatPayClient as Client, WechatPayError } from './wechat-pay.client';

const PLATFORM_SERIAL = 'PUB_KEY_ID_011470939285';
const API_V3_KEY = 'e2e-only-apiv3-key-0123456789abc';

let merchant: { publicKey: string; privateKey: string };
let platform: { publicKey: string; privateKey: string };

const generatePemPair = () =>
  generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

beforeAll(() => {
  merchant = generatePemPair();
  platform = generatePemPair();
});

function createCredentials(): WechatPayCredentials {
  return {
    mchid: '1900009191',
    serialNo: '1D85595D2173619E2F4BC7F2A2A2A2A2A2A2A2A2',
    privateKey: merchant.privateKey,
    apiV3Key: API_V3_KEY,
    platformSerial: PLATFORM_SERIAL,
    platformPublicKey: platform.publicKey
  };
}

const NOW = 1700000000_000;

function createClient() {
  const http = vi.fn() as WechatPayHttp & Mock;
  const client = new Client(createCredentials(), { http, now: () => NOW, nonce: () => '5K8264ILTKCH16CQ2502SI8ZNMTM67VS' });
  return { client, http };
}

function signedResponse(status: number, body: string, overrides: Partial<Record<'Wechatpay-Timestamp' | 'Wechatpay-Nonce' | 'Wechatpay-Serial' | 'Wechatpay-Signature', string>> = {}): WechatPayHttpResponse {
  const timestamp = overrides['Wechatpay-Timestamp'] ?? String(NOW / 1000);
  const nonce = overrides['Wechatpay-Nonce'] ?? 'nonce-1';
  const signature =
    overrides['Wechatpay-Signature'] ?? sign('RSA-SHA256', Buffer.from(`${timestamp}\n${nonce}\n${body}\n`), createPrivateKey(platform.privateKey)).toString('base64');
  return {
    status,
    headers: { 'Wechatpay-Timestamp': timestamp, 'Wechatpay-Nonce': nonce, 'Wechatpay-Serial': overrides['Wechatpay-Serial'] ?? PLATFORM_SERIAL, 'Wechatpay-Signature': signature },
    data: Buffer.from(body)
  };
}

function encryptResource(value: unknown, associatedData = 'transaction') {
  const nonce = randomBytes(6).toString('hex');
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(API_V3_KEY), Buffer.from(nonce, 'utf8'));
  cipher.setAAD(Buffer.from(associatedData));
  const data = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(value))), cipher.final()]);
  return { algorithm: 'AEAD_AES_256_GCM', nonce, associated_data: associatedData, ciphertext: Buffer.concat([data, cipher.getAuthTag()]).toString('base64') };
}

function signedNotification(event: Record<string, unknown>, ageSeconds = 0) {
  const resource = encryptResource(event);
  const body = JSON.stringify({
    id: 'EV-2018022511223320873',
    create_time: '2015-05-20T13:29:35Z',
    resource_type: 'encrypt-resource',
    event_type: 'TRANSACTION.SUCCESS',
    summary: '支付成功',
    resource
  });
  const timestamp = String(NOW / 1000 - ageSeconds);
  const nonce = randomBytes(16).toString('hex');
  const signature = sign('RSA-SHA256', Buffer.from(`${timestamp}\n${nonce}\n${body}\n`), createPrivateKey(platform.privateKey)).toString('base64');
  return { body, headers: { 'Wechatpay-Timestamp': timestamp, 'Wechatpay-Nonce': nonce, 'Wechatpay-Serial': PLATFORM_SERIAL, 'Wechatpay-Signature': signature } };
}

describe('WechatPayClient requests', () => {
  let client: WechatPayClient;
  let http: Mock;

  beforeEach(() => {
    ({ client, http } = createClient());
  });

  it('sends a request signed over method, path with query, timestamp, nonce and body', async () => {
    http.mockResolvedValue(signedResponse(200, '{"prepay_id":"wx201410272009395522657a690389285100"}'));

    await expect(
      client.prepayJsapi({ appid: 'wx-app', description: '公仔', outTradeNo: 'ORDER-1', notifyUrl: 'https://a.test/notify', total: 100, openid: 'o-1' })
    ).resolves.toBe('wx201410272009395522657a690389285100');

    const [method, url, body, headers] = http.mock.calls[0] as [string, string, string, Record<string, string>];
    expect([method, url]).toEqual(['POST', 'https://api.mch.weixin.qq.com/v3/pay/transactions/jsapi']);
    expect(JSON.parse(body)).toEqual({
      appid: 'wx-app',
      mchid: '1900009191',
      description: '公仔',
      out_trade_no: 'ORDER-1',
      notify_url: 'https://a.test/notify',
      amount: { total: 100, currency: 'CNY' },
      payer: { openid: 'o-1' }
    });

    const authorization = headers.Authorization;
    expect(authorization.startsWith('WECHATPAY2-SHA256-RSA2048 mchid="1900009191",nonce_str="5K8264ILTKCH16CQ2502SI8ZNMTM67VS",signature="')).toBe(true);
    expect(authorization).toContain(`,timestamp="${NOW / 1000}",serial_no="1D85595D2173619E2F4BC7F2A2A2A2A2A2A2A2A2"`);
    const signature = /signature="([^"]+)"/.exec(authorization)![1];
    const message = `POST\n/v3/pay/transactions/jsapi\n${NOW / 1000}\n5K8264ILTKCH16CQ2502SI8ZNMTM67VS\n${body}\n`;
    expect(sign('RSA-SHA256', Buffer.from(message), createPrivateKey(merchant.privateKey)).toString('base64')).toBe(signature);
  });

  it('refuses a response whose signature does not verify', async () => {
    http.mockResolvedValue(signedResponse(200, '{"prepay_id":"tampered"}', { 'Wechatpay-Signature': sign('RSA-SHA256', Buffer.from('other'), createPrivateKey(platform.privateKey)).toString('base64') }));

    await expect(client.queryOrder('ORDER-1')).rejects.toThrow('is not signed by the platform');
  });

  it('refuses a response signed for another platform serial', async () => {
    http.mockResolvedValue(signedResponse(200, '{}', { 'Wechatpay-Serial': 'OTHER_SERIAL' }));

    await expect(client.queryOrder('ORDER-1')).rejects.toThrow('is not signed by the platform');
  });

  it('refuses an unsigned response', async () => {
    http.mockResolvedValue({ status: 200, headers: {}, data: Buffer.from('{}') });

    await expect(client.queryOrder('ORDER-1')).rejects.toThrow('is not signed by the platform');
  });

  it('turns an upstream error into a 400 carrying the wechat pay code', async () => {
    http.mockResolvedValue(signedResponse(400, '{"code":"PARAM_ERROR","message":"订单号重复"}'));

    const error = (await client.queryOrder('ORDER-1').catch(e => e)) as WechatPayError;

    expect(error).toBeInstanceOf(WechatPayError);
    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toEqual({ message: '订单号重复', code: 'PARAM_ERROR' });
  });

  it('maps an upstream outage to a 502', async () => {
    http.mockResolvedValue(signedResponse(503, '{"code":"SYSTEM_ERROR","message":"系统繁忙"}'));

    const error = (await client.queryOrder('ORDER-1').catch(e => e)) as WechatPayError;

    expect(error.getStatus()).toBe(502);
    expect(error.upstreamStatus).toBe(503);
  });

  it('queries and closes orders under the merchant id', async () => {
    http.mockResolvedValue(signedResponse(200, '{"trade_state":"SUCCESS"}'));
    await client.queryOrder('ORDER 1');
    http.mockResolvedValue(signedResponse(204, ''));
    await client.closeOrder('ORDER-1');

    expect(http.mock.calls.map(call => [call[0], call[1]])).toEqual([
      ['GET', 'https://api.mch.weixin.qq.com/v3/pay/transactions/out-trade-no/ORDER%201?mchid=1900009191'],
      ['POST', 'https://api.mch.weixin.qq.com/v3/pay/transactions/out-trade-no/ORDER-1/close']
    ]);
    expect(http.mock.calls[1][2]).toBe('{"mchid":"1900009191"}');
  });

  it('applies for and queries refunds', async () => {
    http.mockResolvedValue(signedResponse(200, '{"refund_id":"50200"}'));
    await client.refund({ outTradeNo: 'ORDER-1', outRefundNo: 'REFUND-1', total: 100, refund: 30, reason: ' damaged' });
    http.mockResolvedValue(signedResponse(200, '{"status":"SUCCESS"}'));
    await client.queryRefund('REFUND-1');

    expect(JSON.parse(http.mock.calls[0][2] as string)).toEqual({
      out_trade_no: 'ORDER-1',
      out_refund_no: 'REFUND-1',
      reason: ' damaged',
      amount: { refund: 30, total: 100, currency: 'CNY' }
    });
    expect(http.mock.calls[1][1]).toBe('https://api.mch.weixin.qq.com/v3/refund/domestic/refunds/REFUND-1');
  });
});

describe('WechatPayClient pay params', () => {
  it('signs the mini program / jsapi call with the merchant key', () => {
    const { client } = createClient();

    const params = client.createPayParams('wx-app', 'prepay-1');

    expect(params).toEqual({
      appId: 'wx-app',
      timeStamp: String(NOW / 1000),
      nonceStr: '5K8264ILTKCH16CQ2502SI8ZNMTM67VS',
      package: 'prepay_id=prepay-1',
      signType: 'RSA',
      paySign: sign('RSA-SHA256', Buffer.from(`wx-app\n${NOW / 1000}\n5K8264ILTKCH16CQ2502SI8ZNMTM67VS\nprepay_id=prepay-1\n`), createPrivateKey(merchant.privateKey)).toString('base64')
    });
  });
});

describe('WechatPayClient notifications', () => {
  it('accepts a signed notification and decrypts its resource', () => {
    const { client } = createClient();
    const transaction = { mchid: '1900009191', out_trade_no: 'ORDER-1', trade_state: 'SUCCESS', amount: { total: 100 } };
    const { body, headers } = signedNotification(transaction);

    expect(client.verifyNotification(headers, body)).toBe(true);
    expect(client.readNotification(body)).toEqual({
      id: 'EV-2018022511223320873',
      createTime: '2015-05-20T13:29:35Z',
      eventType: 'TRANSACTION.SUCCESS',
      resourceType: 'encrypt-resource',
      summary: '支付成功',
      resource: transaction
    });
  });

  it('rejects a tampered notification', () => {
    const { client } = createClient();
    const { body, headers } = signedNotification({ trade_state: 'SUCCESS' });

    expect(client.verifyNotification(headers, body.replace('TRANSACTION.SUCCESS', 'TRANSACTION.FAIL'))).toBe(false);
  });

  it('rejects a replayed notification', () => {
    const { client } = createClient();
    const { body, headers } = signedNotification({}, 5 * 60 + 1);

    expect(client.verifyNotification(headers, body)).toBe(false);
  });

  it('rejects a notification signed by another key', () => {
    const { client } = createClient();
    const { body, headers } = signedNotification({});
    const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
    headers['Wechatpay-Signature'] = sign('RSA-SHA256', Buffer.from(`${headers['Wechatpay-Timestamp']}\n${headers['Wechatpay-Nonce']}\n${body}\n`), stranger.privateKey).toString('base64');

    expect(client.verifyNotification(headers, body)).toBe(false);
  });

  it('rejects a notification without the signature headers', () => {
    const { client } = createClient();
    const { body } = signedNotification({});

    expect(client.verifyNotification({}, body)).toBe(false);
  });
});

describe('WechatPayClient credentials', () => {
  it('refuses an api v3 key that is not 32 characters long', () => {
    expect(() => new Client({ ...createCredentials(), apiV3Key: 'short' })).toThrow('APIv3 key must be 32 characters');
  });
});
