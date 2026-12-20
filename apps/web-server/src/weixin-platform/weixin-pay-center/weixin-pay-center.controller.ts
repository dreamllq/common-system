import { Body, Controller, Delete, Get, Param, Post, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { WeixinPayCenterService } from './weixin-pay-center.service';
import { WeixinPayCenterGetPayParamsDto } from './dtos/get-pay-params.dto';
import { SuccessResult } from 'src/common-model';
import { WeixinPayCenterGetPayParamsResponse } from './responses/get-pay-params.res';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';

@AuthenticatedOnly()
@AuthenticatedOnly()
@ApiTags('weixin-official-account')
@UseInterceptors(new TransformInterceptor())
@Controller('weixin-platform/pay-center')
export class WeixinPayCenterController {
  constructor(
    private readonly weixinPayCenterService:WeixinPayCenterService
  ) {}

  @ApiOperation({
    summary: '获取微信 JSAPI / 小程序支付参数（API v3 下单）',
    operationId: 'getPayParams'
  })
  @ApiParam({ name: 'appid' })
  @ApiParam({ name: 'mchid' })
  @ApiOkResponse({ type: WeixinPayCenterGetPayParamsResponse })
  @Post('payParams/:appid/:mchid')
  getPayParams(@Param('appid') appid, @Param('mchid') mchid, @Body() dto:WeixinPayCenterGetPayParamsDto) {
    return this.weixinPayCenterService.getPayParams(appid, mchid, dto);
  }
}
