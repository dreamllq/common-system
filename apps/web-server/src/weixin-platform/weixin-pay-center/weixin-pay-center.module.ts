import { Module } from '@nestjs/common';
import { WeixinPayCenterController } from './weixin-pay-center.controller';
import { WeixinPayCenterService } from './weixin-pay-center.service';
import { WechatPayModule } from '../wechat-pay/wechat-pay.module';

@Module({
  imports: [WechatPayModule],
  controllers: [WeixinPayCenterController],
  providers: [WeixinPayCenterService]
})
export class WeixinPayCenterModule {}
