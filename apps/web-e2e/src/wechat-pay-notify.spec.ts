import { expect, test } from '@playwright/test';
import { createCipheriv, createPrivateKey, randomBytes, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { wechatPayKeysFile } from './global-setup';
import { e2eEnv, wechatAccount, wechatPayMerchant } from './config/env';

const keys = JSON.parse(readFileSync(wechatPayKeysFile, 'utf-8')) as { platformPrivateKey: string; apiV3Key: string };
const notifyUrl = (mchid = wechatPayMerchant.mchid) =>
  `${e2eEnv.apiUrl}/api/weixin-platform/pay-center/notify/commonPay/${wechatAccount.appid}/${mchid}`;

function notification(event: Record<string, unknown>) {
  const nonce = randomBytes(6).toString('hex');
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(keys.apiV3Key), Buffer.from(nonce, 'utf8'));
  cipher.setAAD(Buffer.from('transaction'));
  const ciphertext = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(event))), cipher.final(), cipher.getAuthTag()]).toString('base64');
  const body = JSON.stringify({
    id: 'EV-E2E-1',
    create_time: '2015-05-20T13:29:35Z',
    resource_type: 'encrypt-resource',
    event_type: 'TRANSACTION.SUCCESS',
    summary: '支付成功',
    resource: { algorithm: 'AEAD_AES_256_GCM', ciphertext, nonce, associated_data: 'transaction' }
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonceHeader = randomBytes(16).toString('hex');
  const signature = sign('RSA-SHA256', Buffer.from(`${timestamp}\n${nonceHeader}\n${body}\n`), createPrivateKey(keys.platformPrivateKey)).toString('base64');
  return {
    data: body,
    headers: {
      'Content-Type': 'application/json',
      'Wechatpay-Timestamp': timestamp,
      'Wechatpay-Nonce': nonceHeader,
      'Wechatpay-Serial': wechatPayMerchant.platformSerial,
      'Wechatpay-Signature': signature
    }
  };
}

test.describe('@smoke', () => {
  test('accepts a signed and encrypted wechat pay notification', async ({ request }) => {
    const payload = notification({ mchid: wechatPayMerchant.mchid, out_trade_no: 'ORDER-E2E', trade_state: 'SUCCESS', amount: { total: 1 } });

    const response = await request.post(notifyUrl(), payload);

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ code: 'SUCCESS', message: '成功' });
  });

  test('rejects a tampered wechat pay notification', async ({ request }) => {
    const payload = notification({ trade_state: 'SUCCESS' });
    payload.data = payload.data.replace('TRANSACTION.SUCCESS', 'TRANSACTION.FAIL');

    const response = await request.post(notifyUrl(), payload);

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ code: 'FAIL', message: '验签失败' });
  });

  test('answers 503 for a merchant that is not configured', async ({ request }) => {
    const response = await request.post(notifyUrl('not-a-merchant'), notification({ trade_state: 'SUCCESS' }));

    expect(response.status()).toBe(503);
    expect(await response.json()).toEqual({ code: 'FAIL', message: '商户号尚未就绪' });
  });
});
