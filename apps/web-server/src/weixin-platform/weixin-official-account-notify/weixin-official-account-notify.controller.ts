import { Controller, Get, Logger, Param, Post, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import { WeixinOfficialAccountNotifyService } from './weixin-official-account-notify.service';
import { Public } from 'src/common/decorators/public.decorator';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import { WechatReplyResponse } from './wechat-message';
import { WechatRequest } from './weixin-official-account-notify.middleware';

@ApiTags('weixin-official-account-notify')
@Public()
@Controller('weixin-platform/official-account/notify')
export class WeixinOfficialAccountNotifyController {
  
  private readonly logger = new Logger('WeixinOfficialAccountNotifyController');
  constructor(private readonly weixinOfficialAccountNotifyService:WeixinOfficialAccountNotifyService) {}

  
  @ApiParam({ name: 'appid' })
  @Post(':appid')
  notify(@Req() req: WechatRequest, @Res() res: WechatReplyResponse) {
    this.logger.log(`notifyHandle weixin data: ${JSON.stringify(req.weixin)}`);
    res.reply();
  }

  @ApiParam({ name: 'appid' })
  @Get(':appid')
  checkSignature() {
    return;
  }
}
