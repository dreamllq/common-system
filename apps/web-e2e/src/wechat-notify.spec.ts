import { expect, test, type APIRequestContext } from '@playwright/test';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { e2eEnv, wechatAccount } from './config/env';

const notifyUrl = `${e2eEnv.apiUrl}/api/weixin-platform/official-account/notify/${wechatAccount.appid}`;
const message =
  '<xml><ToUserName><![CDATA[gh_e2e]]></ToUserName><FromUserName><![CDATA[openid-e2e]]></FromUserName>' +
  '<CreateTime>1348831860</CreateTime><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[hello from wechat]]></Content></xml>';

const signature = (...parts: string[]) => createHash('sha1').update(parts.sort().join('')).digest('hex');

const query = (extra: Record<string, string>) => new URLSearchParams({ timestamp: '1700000000', nonce: 'e2e-nonce', ...extra }).toString();

function encrypt(xml: string): string {
  const key = Buffer.from(`${wechatAccount.encodingAesKey}=`, 'base64');
  const msg = Buffer.from(xml, 'utf8');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(msg.length, 0);
  const plain = Buffer.concat([randomBytes(16), length, msg, Buffer.from(wechatAccount.appid, 'utf8')]);
  const padding = 32 - (plain.length % 32);
  const cipher = createCipheriv('aes-256-cbc', key, key.subarray(0, 16));
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(Buffer.concat([plain, Buffer.alloc(padding, padding)])), cipher.final()]).toString('base64');
}

const signed = (body: string) => ({ data: body, headers: { 'Content-Type': 'text/xml' } });

test.describe('@smoke', () => {
  test('verifies wechat official account callbacks', async ({ request }: { request: APIRequestContext }) => {
    const verified = await request.get(
      `${notifyUrl}?${query({ signature: signature(wechatAccount.notifyToken, '1700000000', 'e2e-nonce'), echostr: 'echo-me' })}`
    );
    expect(verified.status()).toBe(200);
    expect(await verified.text()).toBe('echo-me');

    const forged = await request.get(`${notifyUrl}?${query({ signature: 'forged', echostr: 'echo-me' })}`);
    expect(forged.status()).toBe(401);

    const pushed = await request.post(
      `${notifyUrl}?${query({ signature: signature(wechatAccount.notifyToken, '1700000000', 'e2e-nonce') })}`,
      signed(message)
    );
    expect(pushed.status()).toBe(200);
    expect(await pushed.text()).toBe('');

    const encryptValue = encrypt(message);
    const safeMode = await request.post(
      `${notifyUrl}?${query({
        encrypt_type: 'aes',
        msg_signature: signature(wechatAccount.notifyToken, '1700000000', 'e2e-nonce', encryptValue)
      })}`,
      signed(`<xml><ToUserName><![CDATA[gh_e2e]]></ToUserName><Encrypt><![CDATA[${encryptValue}]]></Encrypt></xml>`)
    );
    expect(safeMode.status()).toBe(200);
    expect(await safeMode.text()).toBe('');

    const safeModeForged = await request.post(
      `${notifyUrl}?${query({ encrypt_type: 'aes', msg_signature: 'forged' })}`,
      signed(`<xml><ToUserName><![CDATA[gh_e2e]]></ToUserName><Encrypt><![CDATA[${encrypt(message)}]]></Encrypt></xml>`)
    );
    expect(safeModeForged.status()).toBe(401);
  });
});
