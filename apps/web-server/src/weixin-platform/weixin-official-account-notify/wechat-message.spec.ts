import { describe, it, expect, vi } from 'vitest';
import type { Mock } from 'vitest';
import { createHash } from 'crypto';
import { Readable } from 'stream';
import type { Request, Response } from 'express';
import {
  WechatMessageCrypt,
  WechatMessageError,
  attachReply,
  buildEncryptedEnvelope,
  buildTextReply,
  checkSignature,
  parseMessage,
  readWechatMessage,
  type WechatMessageConfig,
  type WechatReplyResponse
} from './wechat-message';

const sha1 = (text: string) => createHash('sha1').update(text).digest('hex');
const signatureOf = (token: string, timestamp: string, nonce: string) => sha1([token, timestamp, nonce].sort().join(''));
const AES_KEY = Buffer.alloc(32, 1).toString('base64').slice(0, 43);
const config: WechatMessageConfig = { token: 'token', appid: 'wx1', encodingAESKey: AES_KEY, checkSignature: true };

const MESSAGE_XML =
  '<xml><ToUserName><![CDATA[gh_account]]></ToUserName>\n<FromUserName><![CDATA[ openid ]]></FromUserName>' +
  '<CreateTime>1348831860</CreateTime><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[hello &amp; there]]></Content>' +
  '<PicList><item><PicMd5Sum><![CDATA[m1]]></PicMd5Sum></item><item><PicMd5Sum><![CDATA[m2]]></PicMd5Sum></item></PicList>' +
  '<Single><A><![CDATA[x]]></A></Single></xml>';

const MESSAGE = {
  ToUserName: 'gh_account',
  FromUserName: 'openid',
  CreateTime: '1348831860',
  MsgType: 'text',
  Content: 'hello &amp; there',
  PicList: { item: [{ PicMd5Sum: 'm1' }, { PicMd5Sum: 'm2' }] },
  Single: { A: 'x' }
};

function createRes() {
  return { writeHead: vi.fn(), end: vi.fn() } as unknown as WechatReplyResponse & { writeHead: Mock; end: Mock };
}

function createReq({ method = 'POST', query = {}, body }: { method?: string; query?: Record<string, string>; body?: string }): Request {
  const base = { method, query, originalUrl: '/api/weixin-platform/official-account/notify/wx1' };
  if (body === undefined) {
    return base as unknown as Request;
  }
  return { ...base, body } as unknown as Request;
}

describe('checkSignature', () => {
  it('accepts the sha1 of the sorted token, timestamp and nonce', () => {
    expect(checkSignature('token', { signature: signatureOf('token', '2', '1'), timestamp: '2', nonce: '1' })).toBe(true);
  });

  it('rejects a wrong token, signature or missing values', () => {
    expect(checkSignature('other', { signature: signatureOf('token', '2', '1'), timestamp: '2', nonce: '1' })).toBe(false);
    expect(checkSignature('token', { signature: 'nope', timestamp: '2', nonce: '1' })).toBe(false);
    expect(checkSignature('token', { signature: 'nope' })).toBe(false);
  });
});

describe('parseMessage', () => {
  it('turns the callback xml into a plain message', () => {
    expect(parseMessage(MESSAGE_XML)).toEqual(MESSAGE);
  });

  it('keeps entities inside cdata sections untouched', () => {
    expect(parseMessage('<xml><Content><![CDATA[a < b && c]]></Content></xml>')).toEqual({ Content: 'a < b && c' });
  });

  it('fails for a body that is not a message', () => {
    expect(() => parseMessage('plain text')).toThrow(WechatMessageError);
    expect(() => parseMessage('<html><body>x</body></html>')).toThrow(WechatMessageError);
    expect(() => parseMessage('<xml></xml>')).toThrow(WechatMessageError);
  });
});

describe('WechatMessageCrypt', () => {
  const crypt = new WechatMessageCrypt('token', AES_KEY, 'wx1');

  it('signs the sorted token, timestamp, nonce and ciphertext', () => {
    expect(crypt.getSignature('2', '1', 'enc')).toBe(sha1(['1', '2', 'enc', 'token'].join('')));
  });

  it('round trips messages of every padding length', () => {
    for (let length = 0; length <= 70; length++) {
      const xml = `<xml><Content><![CDATA[${'中'.repeat(length)}]]></Content></xml>`;
      const encrypt = crypt.encrypt(xml);

      expect(Buffer.from(encrypt, 'base64').length % 32).toBe(0);
      expect(crypt.decrypt(encrypt)).toEqual({ message: xml, appid: 'wx1' });
    }
  });

  it('produces a different ciphertext for every call', () => {
    expect(crypt.encrypt('<xml/>')).not.toBe(crypt.encrypt('<xml/>'));
  });

  it('refuses a message that belongs to another account', () => {
    const other = new WechatMessageCrypt('token', AES_KEY, 'wx2').encrypt('<xml/>');

    expect(() => crypt.decrypt(other)).toThrow(WechatMessageError);
  });

  it('refuses a key that is not 43 base64 characters', () => {
    expect(() => new WechatMessageCrypt('token', 'too-short', 'wx1')).toThrow('invalid encodingAESKey');
  });
});

describe('replies', () => {
  const context = { message: MESSAGE, crypt: null, encrypted: false };

  it('builds a text reply addressed to the given recipient', () => {
    const xml = buildTextReply('openid', 'gh_account', 'hi');

    expect(parseMessage(xml)).toEqual({
      ToUserName: 'openid',
      FromUserName: 'gh_account',
      MsgType: 'text',
      Content: 'hi',
      CreateTime: expect.stringMatching(/^\d+$/)
    });
  });

  it('splits a cdata end marker in the content', () => {
    expect(parseMessage(buildTextReply('gh', 'o1', 'a]]>b')).Content).toBe('a]]>b');
  });

  it('ends the response with an empty body when there is nothing to reply', () => {
    const res = createRes();

    attachReply(res, context);
    res.reply();

    expect(res.writeHead).toHaveBeenCalledWith(200);
    expect(res.end).toHaveBeenCalledWith('');
  });

  it('sends a plaintext reply addressed back to the sender', () => {
    const res = createRes();

    attachReply(res, context);
    res.reply('thanks');

    expect(res.writeHead).toHaveBeenCalledWith(200);
    expect(parseMessage(res.end.mock.calls[0][0])).toMatchObject({ ToUserName: 'openid', FromUserName: 'gh_account', Content: 'thanks' });
  });

  it('wraps the reply in a signed encrypted envelope', () => {
    const crypt = new WechatMessageCrypt('token', AES_KEY, 'wx1');
    const res = createRes();

    attachReply(res, { message: MESSAGE, crypt, encrypted: true });
    res.reply('secret');

    const envelope = parseMessage(res.end.mock.calls[0][0]) as Record<string, string>;
    expect(crypt.getSignature(envelope.TimeStamp, envelope.Nonce, envelope.Encrypt)).toBe(envelope.MsgSignature);
    expect(parseMessage(crypt.decrypt(envelope.Encrypt).message)).toMatchObject({ Content: 'secret', ToUserName: 'openid' });
  });

  it('builds the envelope through the exported helper as well', () => {
    const crypt = new WechatMessageCrypt('token', AES_KEY, 'wx1');

    const envelope = parseMessage(buildEncryptedEnvelope(crypt, '<xml>x</xml>')) as Record<string, string>;

    expect(crypt.getSignature(envelope.TimeStamp, envelope.Nonce, envelope.Encrypt)).toBe(envelope.MsgSignature);
    expect(crypt.decrypt(envelope.Encrypt).message).toBe('<xml>x</xml>');
  });
});

describe('readWechatMessage', () => {
  it('answers the url verification with the echo string', async () => {
    const res = createRes();
    const req = createReq({
      method: 'GET',
      query: { signature: signatureOf('token', '1', '2'), timestamp: '1', nonce: '2', echostr: 'echo-me' }
    });

    expect(await readWechatMessage(config, req, res)).toBeNull();
    expect(res.writeHead).toHaveBeenCalledWith(200);
    expect(res.end).toHaveBeenCalledWith('echo-me');
  });

  it('rejects a request with a wrong signature', async () => {
    const res = createRes();
    const req = createReq({ method: 'GET', query: { signature: 'bad', timestamp: '1', nonce: '2', echostr: 'echo-me' } });

    expect(await readWechatMessage(config, req, res)).toBeNull();
    expect(res.writeHead).toHaveBeenCalledWith(401);
    expect(res.end).toHaveBeenCalledWith('Invalid signature');
  });

  it('skips the signature check when the account turned it off', async () => {
    const res = createRes();
    const req = createReq({ method: 'GET', query: { echostr: 'echo-me' } });

    expect(await readWechatMessage({ ...config, checkSignature: false }, req, res)).toBeNull();
    expect(res.end).toHaveBeenCalledWith('echo-me');
  });

  it('parses a plaintext message from the request body', async () => {
    const req = createReq({ query: { signature: signatureOf('token', '1', '2'), timestamp: '1', nonce: '2' }, body: MESSAGE_XML });

    expect(await readWechatMessage(config, req, createRes())).toEqual({ message: MESSAGE, crypt: null, encrypted: false });
  });

  it('reads the body from the stream when no body parser ran', async () => {
    const req = Object.assign(Readable.from([Buffer.from(MESSAGE_XML.slice(0, 50)), Buffer.from(MESSAGE_XML.slice(50))]), {
      method: 'POST',
      query: {}
    }) as unknown as Request;

    expect(await readWechatMessage({ ...config, checkSignature: false }, req, createRes())).toEqual({
      message: MESSAGE,
      crypt: null,
      encrypted: false
    });
  });

  it('fails on an empty body', async () => {
    const req = Object.assign(Readable.from([]), { method: 'POST', query: {} }) as unknown as Request;

    await expect(readWechatMessage({ ...config, checkSignature: false }, req, createRes())).rejects.toThrow('body is empty');
  });

  describe('encrypted mode', () => {
    const crypt = new WechatMessageCrypt(config.token, config.encodingAESKey, config.appid);

    function encryptedQuery(encrypt: string) {
      return { encrypt_type: 'aes', timestamp: '17', nonce: 'nonce', msg_signature: crypt.getSignature('17', 'nonce', encrypt) };
    }

    function wrapped(encrypt: string) {
      return `<xml><ToUserName><![CDATA[gh_account]]></ToUserName><Encrypt><![CDATA[${encrypt}]]></Encrypt></xml>`;
    }

    it('answers the url verification with the decrypted echo string', async () => {
      const res = createRes();
      const echostr = crypt.encrypt('echo-me');
      const req = createReq({ method: 'GET', query: { ...encryptedQuery(echostr), echostr } });

      expect(await readWechatMessage(config, req, res)).toBeNull();
      expect(res.end).toHaveBeenCalledWith('echo-me');
    });

    it('rejects a wrong message signature', async () => {
      const res = createRes();
      const req = createReq({ method: 'GET', query: { ...encryptedQuery('other'), echostr: crypt.encrypt('echo-me') } });

      expect(await readWechatMessage(config, req, res)).toBeNull();
      expect(res.writeHead).toHaveBeenCalledWith(401);
    });

    it('verifies, decrypts and parses the message', async () => {
      const encrypt = crypt.encrypt(MESSAGE_XML);
      const req = createReq({ query: encryptedQuery(encrypt), body: wrapped(encrypt) });

      const context = await readWechatMessage(config, req, createRes());

      expect(context.message).toEqual(MESSAGE);
      expect(context.encrypted).toBe(true);
      expect(context.crypt.getSignature('1', '2', '3')).toBe(crypt.getSignature('1', '2', '3'));
    });

    it('refuses a message signed for another ciphertext', async () => {
      const req = createReq({ query: encryptedQuery('other'), body: wrapped(crypt.encrypt(MESSAGE_XML)) });
      const res = createRes();

      expect(await readWechatMessage(config, req, res)).toBeNull();
      expect(res.writeHead).toHaveBeenCalledWith(401);
    });

    it('refuses a message without an encrypted payload', async () => {
      const req = createReq({ query: encryptedQuery('x'), body: '<xml><ToUserName><![CDATA[gh]]></ToUserName></xml>' });

      await expect(readWechatMessage(config, req, createRes())).rejects.toThrow(WechatMessageError);
    });
  });
});
