import { Controller, Get, Module, Post, Req, Res, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Request } from 'express';
import { createHash } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { WeixinOfficialAccountConfigService } from 'src/weixin/weixin-official-account-config/weixin-official-account-config.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { WECHAT_NOTIFY_BODY_PARSER, WeixinOfficialAccountNotifyMiddleware } from './weixin-official-account-notify.middleware';
import { WechatMessageCrypt, parseMessage, type WechatReplyResponse } from './wechat-message';

const AES_KEY = Buffer.alloc(32, 1).toString('base64').slice(0, 43);
const TOKEN = 'token';
const sha1 = (text: string) => createHash('sha1').update(text).digest('hex');
const signature = (timestamp: string, nonce: string) => sha1([TOKEN, timestamp, nonce].sort().join(''));

const MESSAGE_XML =
  '<xml><ToUserName><![CDATA[gh_account]]></ToUserName><FromUserName><![CDATA[openid]]></FromUserName>' +
  '<CreateTime>1348831860</CreateTime><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[hello]]></Content></xml>';
const MESSAGE = {
  ToUserName: 'gh_account',
  FromUserName: 'openid',
  CreateTime: '1348831860',
  MsgType: 'text',
  Content: 'hello'
};

let captured: unknown;
let replyWith = '';

@Controller('weixin-platform/official-account/notify')
class NotifyProbeController {
  @Post(':appid')
  notify(@Req() req: Request & { weixin?: unknown }, @Res() res: WechatReplyResponse) {
    captured = req.weixin;
    res.reply(replyWith);
  }

  @Get(':appid')
  verify() {
    return 'controller reached';
  }
}

@Module({
  controllers: [NotifyProbeController],
  providers: [
    WeixinOfficialAccountNotifyMiddleware,
    { provide: WeixinService, useValue: { findByAppid: vi.fn() } },
    { provide: WeixinOfficialAccountConfigService, useValue: { getByWeixinId: vi.fn() } }
  ]
})
class NotifyProbeModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(WECHAT_NOTIFY_BODY_PARSER, WeixinOfficialAccountNotifyMiddleware).forRoutes(NotifyProbeController);
  }
}

describe('WeixinOfficialAccountNotifyMiddleware over http', () => {
  let app: NestExpressApplication;
  let base: string;
  let findByAppid: Mock;
  let getByWeixinId: Mock;
  const notify = (query: Record<string, string>, body?: string, contentType = 'text/xml') =>
    fetch(`${base}/api/weixin-platform/official-account/notify/wx1?${new URLSearchParams(query)}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': contentType },
      body
    });

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({ imports: [NotifyProbeModule] }).compile();
    findByAppid = module.get(WeixinService).findByAppid as Mock;
    getByWeixinId = module.get(WeixinOfficialAccountConfigService).getByWeixinId as Mock;
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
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
    replyWith = '';
    findByAppid.mockResolvedValue({ id: 'w1', appid: 'wx1', appSecret: 'secret' });
    getByWeixinId.mockResolvedValue({ token: TOKEN, encodingAesKey: AES_KEY, checkSignature: true });
  });

  it('answers the url verification for the account named in the route', async () => {
    const response = await notify({ signature: signature('1', '2'), timestamp: '1', nonce: '2', echostr: 'echo-me' });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('echo-me');
    expect(findByAppid).toHaveBeenCalledWith('wx1');
    expect(getByWeixinId).toHaveBeenCalledWith('w1');
  });

  it('rejects a verification with a wrong signature', async () => {
    const response = await notify({ signature: 'bad', timestamp: '1', nonce: '2', echostr: 'echo-me' });

    expect(response.status).toBe(401);
    expect(await response.text()).toBe('Invalid signature');
  });

  it('hands the parsed xml message to the controller and answers with an empty body', async () => {
    const response = await notify({ signature: signature('1', '2'), timestamp: '1', nonce: '2' }, MESSAGE_XML);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
    expect(captured).toEqual(MESSAGE);
  });

  it('parses bodies declared as application/xml too', async () => {
    const response = await notify({ signature: signature('1', '2'), timestamp: '1', nonce: '2' }, MESSAGE_XML, 'application/xml');

    expect(response.status).toBe(200);
    expect(captured).toEqual(MESSAGE);
  });

  it('rejects a message with a wrong signature before it reaches the controller', async () => {
    const response = await notify({ signature: 'bad', timestamp: '1', nonce: '2' }, MESSAGE_XML);

    expect(response.status).toBe(401);
    expect(captured).toBeUndefined();
  });

  it('lets the controller reply with a text message', async () => {
    replyWith = 'thanks';
    const response = await notify({ signature: signature('1', '2'), timestamp: '1', nonce: '2' }, MESSAGE_XML);

    expect(response.status).toBe(200);
    expect(parseMessage(await response.text())).toMatchObject({ ToUserName: 'openid', FromUserName: 'gh_account', Content: 'thanks' });
  });

  it('decrypts messages of accounts in safe mode and encrypts the reply', async () => {
    const crypt = new WechatMessageCrypt(TOKEN, AES_KEY, 'wx1');
    const encrypt = crypt.encrypt(MESSAGE_XML);
    replyWith = 'safe';
    getByWeixinId.mockResolvedValue({ token: TOKEN, encodingAesKey: AES_KEY, checkSignature: false });

    const response = await notify(
      {
        encrypt_type: 'aes',
        timestamp: '17',
        nonce: 'nonce',
        msg_signature: crypt.getSignature('17', 'nonce', encrypt)
      },
      `<xml><ToUserName><![CDATA[gh_account]]></ToUserName><Encrypt><![CDATA[${encrypt}]]></Encrypt></xml>`
    );

    expect(response.status).toBe(200);
    expect(captured).toEqual(MESSAGE);
    const envelope = parseMessage(await response.text()) as Record<string, string>;
    expect(crypt.getSignature(envelope.TimeStamp, envelope.Nonce, envelope.Encrypt)).toBe(envelope.MsgSignature);
    expect(parseMessage(crypt.decrypt(envelope.Encrypt).message)).toMatchObject({ Content: 'safe' });
  });

  it('always verifies the signature of encrypted messages, even when the account disabled it for plaintext', async () => {
    const crypt = new WechatMessageCrypt(TOKEN, AES_KEY, 'wx1');
    getByWeixinId.mockResolvedValue({ token: TOKEN, encodingAesKey: AES_KEY, checkSignature: false });

    const response = await notify(
      { encrypt_type: 'aes', timestamp: '17', nonce: 'nonce', msg_signature: 'forged' },
      `<xml><ToUserName><![CDATA[gh_account]]></ToUserName><Encrypt><![CDATA[${crypt.encrypt(MESSAGE_XML)}]]></Encrypt></xml>`
    );

    expect(response.status).toBe(401);
    expect(captured).toBeUndefined();
  });

  it('skips the plaintext signature check when the account turned it off', async () => {
    getByWeixinId.mockResolvedValue({ token: TOKEN, encodingAesKey: AES_KEY, checkSignature: false });

    const response = await notify({}, MESSAGE_XML);

    expect(response.status).toBe(200);
    expect(captured).toEqual(MESSAGE);
  });
});
