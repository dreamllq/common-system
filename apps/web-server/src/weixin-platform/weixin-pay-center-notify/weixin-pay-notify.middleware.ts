import { Injectable, NestMiddleware, type RawBodyRequest } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { WechatPayClientFactory } from '../wechat-pay/wechat-pay-client.factory';
import type { WechatPayNotification } from '../wechat-pay/wechat-pay.client';

export type WeixinPayNotifyRequest = RawBodyRequest<Request> & {
  wechatPayNotification?: WechatPayNotification<Record<string, unknown>>;
};

const fail = (res: Response, status: number, message: string) => {
  res.status(status).json({ code: 'FAIL', message });
};

@Injectable()
export class WeixinPayNotifyMiddleware implements NestMiddleware {
  constructor(private readonly clientFactory: WechatPayClientFactory) {}

  async use(req: WeixinPayNotifyRequest, res: Response, next: NextFunction) {
    let client;
    try {
      client = await this.clientFactory.create(String(req.params.mchid));
    } catch {
      fail(res, 503, '商户号尚未就绪');
      return;
    }

    const body = req.rawBody?.toString('utf8') ?? '';
    if (!client.verifyNotification(req.headers, body)) {
      fail(res, 401, '验签失败');
      return;
    }

    try {
      req.wechatPayNotification = client.readNotification(body);
    } catch {
      fail(res, 400, '通知解密失败');
      return;
    }
    next();
  }
}
