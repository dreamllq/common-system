import { Body, Controller, Delete, Get, Param, Post, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { WeixinOfficialAccountService } from './weixin-official-account.service';
import { GetJssdkSignatureDto } from './dtos/get-jssdk-signature.dto';
import { DeleteSuccessResult } from 'src/common-model';
import { SendTemplateDto } from './dtos/send-template.dto';
import { WeixinOfficialAccountGetAccessTokenResponse } from './responses/get-access-token.res';
import { Public } from 'src/common/decorators/public.decorator';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { WeixinOfficialAccountGetNotifyUrlResponse } from './responses/get-notify-url.res';

@ApiTags('weixin-official-account')
@UseInterceptors(new TransformInterceptor())
@Controller('weixin-platform/official-account')
export class WeixinOfficialAccountController {
  constructor(private readonly weixinOfficialAccountService:WeixinOfficialAccountService) {}

  @ApiOperation({
    summary: '获取accessToken',
    operationId: 'getAccessToken'
  })
  @ApiParam({ name: 'appid' })
  @ApiOkResponse({ type: WeixinOfficialAccountGetAccessTokenResponse })
  @RequirePermissions('weixin_read')
  @Get('getAccessToken/:appid')
  async getAccessToken(@Param('appid') appid) {
    return this.weixinOfficialAccountService.getAccessToken(appid);
  }

  @ApiOperation({
    summary: '获取公众号接收消息地址',
    operationId: 'getNotifyUrl'
  })
  @ApiParam({ name: 'appid' })
  @ApiOkResponse({ type: WeixinOfficialAccountGetNotifyUrlResponse })
  @Public()
  @Get('getNotifyUrl/:appid')
  getNotifyUrl(@Param('appid') appid) {
    return (process.env.LWS_PROTOCOL || 'http') + '://' + (process.env.LWS_HOST || '127.0.0.1') + `/api/weixin-platform/official-account/notify/${appid}`;
  }

  @ApiOperation({
    summary: '获取jssdk 认证签名',
    operationId: 'getJssdkSignature'
  })
  @ApiParam({ name: 'appid' })
  @Public()
  @Post('jssdk/get-signature/:appid')
  async getJssdkSignature(@Body() getJssdkSignatureDto:GetJssdkSignatureDto, @Param('appid') appid) {
    const signatureData = this.weixinOfficialAccountService.getJssdkSignature(appid, getJssdkSignatureDto);
    return signatureData;
  }

  @ApiOperation({
    summary: '获取所有模板列表',
    operationId: 'getTemplates' 
  })
  @ApiParam({ name: 'appid' })
  @RequirePermissions('weixin_read')
  @Get('templates/:appid')
  async getTemplates(@Param('appid') appid) {
    const data = await this.weixinOfficialAccountService.getAllPrivateTemplate(appid);
    return data.template_list;
  }

  @ApiOperation({
    summary: '删除模板',
    operationId: 'removeTemplate'
  })
  @ApiParam({ name: 'id' })
  @ApiParam({ name: 'appid' })
  @ApiOkResponse({ type: DeleteSuccessResult })
  @RequirePermissions('weixin_write')
  @Delete('templates/:id/:appid')
  removeTemplate(@Param('id') templateId, @Param('appid') appid) {
    return this.weixinOfficialAccountService.delPrivateTemplate(appid, templateId);
  }

  @ApiOperation({
    summary: '发送模板',
    operationId: 'send'
  })
  @ApiParam({ name: 'appid' })
  @RequirePermissions('weixin_write')
  @Post('send/:appid')
  async send(@Body() sendTemplateDto: SendTemplateDto, @Param('appid') appid) {
    return await this.weixinOfficialAccountService.sendTemplate(appid, sendTemplateDto);
  }
}
