import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { WeixinPayCenterNotifyController } from './weixin-pay-center-notify.controller';
import { WeixinPayNotifyMiddleware } from './weixin-pay-notify.middleware';
import { WechatPayModule } from '../wechat-pay/wechat-pay.module';

@Module({
  imports: [WechatPayModule],
  controllers: [WeixinPayCenterNotifyController]
})
export class WeixinPayCenterNotifyModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(WeixinPayNotifyMiddleware).forRoutes(WeixinPayCenterNotifyController);
  }
}
