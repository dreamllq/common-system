import { Module } from '@nestjs/common';
import { FileModule } from 'src/file/file.module';
import { WeixinModule } from 'src/weixin/weixin.module';
import { WechatPayClientFactory } from './wechat-pay-client.factory';

@Module({
  imports: [WeixinModule, FileModule],
  providers: [WechatPayClientFactory],
  exports: [WechatPayClientFactory]
})
export class WechatPayModule {}
