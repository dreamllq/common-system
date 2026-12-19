import { Injectable, Logger } from '@nestjs/common';
import { EventTypeEventEnum, MsgTypeEnum, SubscribeNotify, UnsubscribeNotify } from './weixin-official-account-notify.type';
import { WeixinService } from 'src/weixin/weixin.service';
import { WeixinOfficialAccountConfigService } from 'src/weixin/weixin-official-account-config/weixin-official-account-config.service';
import { WeixinOfficialAccountService } from '../weixin-official-account/weixin-official-account.service';
import { attachReply, readWechatMessage, WechatReplyResponse } from './wechat-message';

@Injectable()
export class WeixinOfficialAccountNotifyService {
  private readonly logger = new Logger('WechatNotifyService');

  constructor(
    private readonly weixinOfficialAccountService: WeixinOfficialAccountService,
    // private readonly wechatUserService: WechatUserService,
    private readonly weixinOfficialAccountConfigService: WeixinOfficialAccountConfigService,
    private readonly weixinService : WeixinService
  ) {}

  async notifyHandle(appid, req, res: WechatReplyResponse) {
    const weixin = await this.weixinService.findByAppid(appid);
    const weixinOfficialAccountConfig = await this.weixinOfficialAccountConfigService.getByWeixinId(weixin.id);
    const context = await readWechatMessage({
      token: weixinOfficialAccountConfig.token,
      appid: weixin.appid,
      encodingAESKey: weixinOfficialAccountConfig.encodingAesKey,
      // 由于微信公众平台接口调试工具在明文模式下不发送签名，所以如要使用该测试工具，请将其设置为false
      checkSignature: weixinOfficialAccountConfig.checkSignature
    }, req, res);
    if (!context) {
      return;
    }
    const data = context.message;
    this.logger.log(`notifyHandle weixin data: ${JSON.stringify(data)}`);
    attachReply(res, context);
    const msgType:MsgTypeEnum = data.MsgType as MsgTypeEnum;
    if (msgType === MsgTypeEnum.Event) {
      res.reply((await this.eventMessageHandle(appid, data)) as string);
    } else {
      res.reply('aa');
    }
  }

  private textMessageHandle(appid, data) {}

  private imageMessageHandle(appid, data) {}

  private voiceMessageHandle(appid, data) {}

  private videoMessageHandle(appid, data) {}

  private shortVideoMessageHandle(appid, data) {}

  private locationMessageHandle(appid, data) {}

  private linkMessageHandle(appid, data) {}

  private async eventMessageHandle(appid, data): Promise<string | void> {
    const event = data.Event;
    if (event === EventTypeEventEnum.Subscribe) {
      return this.eventSubscribeMessageHandle(appid, data as SubscribeNotify);
    } else if (event === EventTypeEventEnum.Unsubscribe) {
      return this.eventUnsubscribeMessageHandle(appid, data as UnsubscribeNotify);
    }
  }

  private async eventSubscribeMessageHandle(appid, data: SubscribeNotify): Promise<string | undefined> {
    const client = await this.weixinOfficialAccountService.getClientByAppid(appid);
    const userInfo = await client.getUser(data.FromUserName);
    this.logger.log(`eventSubscribeMessageHandle user data: ${JSON.stringify(userInfo)}`);
    // await this.wechatUserService.create(userInfo);
    return 'hello';
  }

  private eventUnsubscribeMessageHandle(appid, data: UnsubscribeNotify) {}

  private eventScanMessageHandle(data) {}

  private eventLocationMessageHandle(data) {}

  private eventClickMessageHandle(data) {}

  private eventHandleMessageHandle(data) {}
}
