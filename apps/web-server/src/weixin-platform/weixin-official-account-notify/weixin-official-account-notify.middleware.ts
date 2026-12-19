import { Injectable, NestMiddleware } from '@nestjs/common';
import { text } from 'express';
import { NextFunction, Request, Response } from 'express';
import { WeixinOfficialAccountConfigService } from 'src/weixin/weixin-official-account-config/weixin-official-account-config.service';
import { WeixinService } from 'src/weixin/weixin.service';
import { attachReply, readWechatMessage, WechatMessage, WechatReplyResponse } from './wechat-message';

export type WechatRequest = Request & { weixin?: WechatMessage };

export const WECHAT_NOTIFY_BODY_PARSER = text({ type: () => true, limit: '256kb' });

@Injectable()
export class WeixinOfficialAccountNotifyMiddleware implements NestMiddleware {
  constructor(
    private readonly weixinOfficialAccountConfigService: WeixinOfficialAccountConfigService,
    private readonly weixinService: WeixinService
  ) {}

  async use(req: Request, res: Response, next: NextFunction) {
    const appid = req.params.appid;
    const weixin = await this.weixinService.findByAppid(appid);
    const weixinOfficialAccountConfig = await this.weixinOfficialAccountConfigService.getByWeixinId(weixin.id);
    const context = await readWechatMessage(
      {
        token: weixinOfficialAccountConfig.token,
        appid: weixin.appid,
        encodingAESKey: weixinOfficialAccountConfig.encodingAesKey,
        // 由于微信公众平台接口调试工具在明文模式下不发送签名，所以如要使用该测试工具，请将其设置为false
        checkSignature: weixinOfficialAccountConfig.checkSignature
      },
      req,
      res
    );
    if (!context) {
      return;
    }
    (req as WechatRequest).weixin = context.message;
    attachReply(res as WechatReplyResponse, context);
    next();
  }
}
