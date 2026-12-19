import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Mock } from 'vitest';
import { createHash } from 'crypto';
import { WeixinService } from 'src/weixin/weixin.service';
import { WeixinOfficialAccountConfigService } from 'src/weixin/weixin-official-account-config/weixin-official-account-config.service';
import { WeixinOfficialAccountService } from '../weixin-official-account/weixin-official-account.service';
import { WeixinOfficialAccountNotifyService } from './weixin-official-account-notify.service';
import { parseMessage, type WechatReplyResponse } from './wechat-message';

const TOKEN = 'token';
const AES_KEY = Buffer.alloc(32, 1).toString('base64').slice(0, 43);
const sha1 = (text: string) => createHash('sha1').update(text).digest('hex');
const signature = () => sha1([TOKEN, '1', '2'].sort().join(''));

const message = (fields: Record<string, string>) =>
  `<xml><ToUserName><![CDATA[gh_account]]></ToUserName><FromUserName><![CDATA[o1]]></FromUserName>${Object.entries(fields)
    .map(([key, value]) => `<${key}><![CDATA[${value}]]></${key}>`)
    .join('')}</xml>`;

describe('WeixinOfficialAccountNotifyService.notifyHandle', () => {
  let weixinService: { findByAppid: Mock };
  let configService: { getByWeixinId: Mock };
  let weixinOfficialAccountService: { getClientByAppid: Mock };
  let client: { getUser: Mock };
  let service: WeixinOfficialAccountNotifyService;

  const createReq = (body: string, query: Record<string, string> = {}) => ({ method: 'POST', body, query }) as any;
  const createRes = () => ({ writeHead: vi.fn(), end: vi.fn() }) as unknown as WechatReplyResponse & { writeHead: Mock; end: Mock };
  const replyOf = (res: { end: Mock }) => parseMessage(res.end.mock.calls[0][0]);

  beforeEach(() => {
    weixinService = { findByAppid: vi.fn().mockResolvedValue({ id: 'w1', appid: 'wx1' }) };
    configService = {
      getByWeixinId: vi.fn().mockResolvedValue({ token: TOKEN, encodingAesKey: AES_KEY, checkSignature: false })
    };
    client = { getUser: vi.fn() };
    weixinOfficialAccountService = { getClientByAppid: vi.fn().mockResolvedValue(client) };
    service = new WeixinOfficialAccountNotifyService(weixinOfficialAccountService as any, configService as any, weixinService as any);
  });

  it('loads the subscribing user and greets them', async () => {
    client.getUser.mockResolvedValue({ openid: 'o1', subscribe: 1, nickname: 'nick' });
    const res = createRes();

    await service.notifyHandle('wx1', createReq(message({ MsgType: 'event', Event: 'subscribe' })), res);

    expect(weixinService.findByAppid).toHaveBeenCalledWith('wx1');
    expect(configService.getByWeixinId).toHaveBeenCalledWith('w1');
    expect(client.getUser).toHaveBeenCalledWith('o1');
    expect(res.writeHead).toHaveBeenCalledWith(200);
    expect(replyOf(res)).toMatchObject({ ToUserName: 'o1', FromUserName: 'gh_account', Content: 'hello' });
  });

  it('answers an ordinary message with a fixed text', async () => {
    const res = createRes();

    await service.notifyHandle('wx1', createReq(message({ MsgType: 'text', Content: 'hi' })), res);

    expect(client.getUser).not.toHaveBeenCalled();
    expect(replyOf(res)).toMatchObject({ ToUserName: 'o1', Content: 'aa' });
  });

  it('ends an unsubscribe event with an empty body', async () => {
    const res = createRes();

    await service.notifyHandle('wx1', createReq(message({ MsgType: 'event', Event: 'unsubscribe' })), res);

    expect(client.getUser).not.toHaveBeenCalled();
    expect(res.end).toHaveBeenCalledWith('');
  });

  it('ignores events it does not handle', async () => {
    const res = createRes();

    await service.notifyHandle('wx1', createReq(message({ MsgType: 'event', Event: 'CLICK' })), res);

    expect(res.end).toHaveBeenCalledWith('');
  });

  it('does not handle a message whose signature does not verify', async () => {
    configService.getByWeixinId.mockResolvedValue({ token: TOKEN, encodingAesKey: AES_KEY, checkSignature: true });
    const res = createRes();

    await service.notifyHandle('wx1', createReq(message({ MsgType: 'text', Content: 'hi' }), { signature: 'bad', timestamp: '1', nonce: '2' }), res);

    expect(res.writeHead).toHaveBeenCalledWith(401);
    expect(res.end).toHaveBeenCalledWith('Invalid signature');
  });

  it('handles a correctly signed message when signatures are required', async () => {
    configService.getByWeixinId.mockResolvedValue({ token: TOKEN, encodingAesKey: AES_KEY, checkSignature: true });
    const res = createRes();

    await service.notifyHandle('wx1', createReq(message({ MsgType: 'text', Content: 'hi' }), { signature: signature(), timestamp: '1', nonce: '2' }), res);

    expect(replyOf(res)).toMatchObject({ Content: 'aa' });
  });
});
