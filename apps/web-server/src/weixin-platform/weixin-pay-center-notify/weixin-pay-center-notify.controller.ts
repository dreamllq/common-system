import { Controller, HttpCode, Logger, Post, Req } from '@nestjs/common';
import { Public } from 'src/common/decorators/public.decorator';
import { WeixinPayNotifyRequest } from './weixin-pay-notify.middleware';

@Public()
@Controller('weixin-platform/pay-center/notify')
export class WeixinPayCenterNotifyController {
  private readonly logger = new Logger('WeixinPayCenterNotifyController');

  @HttpCode(200)
  @Post('commonPay/:appid/:mchid')
  commonPay(@Req() req: WeixinPayNotifyRequest) {
    this.logger.log(`[commonPay] ${req.params.appid} ${req.params.mchid} event: ${JSON.stringify(req.wechatPayNotification)}`);
    return { code: 'SUCCESS', message: '成功' };
  }

  @HttpCode(200)
  @Post('nativePay/:appid/:mchid')
  nativePay(@Req() req: WeixinPayNotifyRequest) {
    this.logger.log(`[nativePay] ${req.params.appid} ${req.params.mchid} event: ${JSON.stringify(req.wechatPayNotification)}`);
    return { code: 'SUCCESS', message: '成功' };
  }

  @HttpCode(200)
  @Post('refund/:appid/:mchid')
  refund(@Req() req: WeixinPayNotifyRequest) {
    this.logger.log(`[refund] ${req.params.appid} ${req.params.mchid} event: ${JSON.stringify(req.wechatPayNotification)}`);
    return { code: 'SUCCESS', message: '成功' };
  }
}
