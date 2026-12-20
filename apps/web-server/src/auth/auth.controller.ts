import { Body, Controller, Get, HttpCode, Post, Req, Request, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { AuthService } from './auth.service';
import { AuthRefreshDto } from './dtos/refresh.dto';
import { LoginByCodeDto } from './dtos/login-by-code.dto';
import { LoginBySmsCodeDto } from './dtos/login-by-sms-code.dto';
import { LoginByWeixinDto } from './dtos/login-by-weixin.dto';
import { LoginDto } from './dtos/login.dto';
import { AuthChangePasswordDto } from './dtos/change-password.dto';
import { AuthReauthDto } from './dtos/reauth.dto';
import { AuthLoginSuccessResponse } from './responses/login.res';
import { AuthVerifyResponse } from './responses/verify.res';
import { Public } from 'src/common/decorators/public.decorator';
import { SuccessResult } from 'src/common-model';
import { ACCESS_TOKEN_COOKIE, requestCookie } from 'src/iam/http';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';
import { ExemptFromPasswordChange } from 'src/common/decorators/exempt-from-password-change.decorator';

const bearerToken = (request: AuthenticatedRequest) => request.headers.authorization?.replace(/^Bearer\s+/i, '');

@ApiTags('auth')
@UseInterceptors(new TransformInterceptor())
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({
    summary: '验证当前会话是否有效',
    operationId: 'verify'
  })
  @ApiOkResponse({ type: AuthVerifyResponse })
  @Public()
  @Get('verify')
  async verify(@Req() req: AuthenticatedRequest) {
    const token = bearerToken(req) ?? requestCookie(req, ACCESS_TOKEN_COOKIE);
    return this.authService.verifyAccessToken(token).then(
      () => true,
      () => false
    );
  }

  @AuthenticatedOnly()
  @ExemptFromPasswordChange()
  @ApiOperation({
    summary: '退出登录，吊销当前会话',
    operationId: 'logout'
  })
  @ApiOkResponse({ type: SuccessResult })
  @HttpCode(200)
  @Post('logout')
  async logout(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(req.user, { req, res });
    return null;
  }

  @AuthenticatedOnly()
  @ExemptFromPasswordChange()
  @ApiOperation({
    summary: '修改当前账号的密码；成功后其它设备上的登录全部失效',
    operationId: 'changePassword'
  })
  @ApiBody({ type: AuthChangePasswordDto })
  @ApiOkResponse({ type: SuccessResult })
  @HttpCode(200)
  @Post('password')
  async changePassword(@Req() req: AuthenticatedRequest, @Body() dto: AuthChangePasswordDto) {
    await this.authService.changePassword(req.user, dto.oldPassword, dto.newPassword, { req });
    return null;
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '高危操作前重新验证密码；验证通过后一段时间内的高危操作不再要求验证',
    operationId: 'reauth'
  })
  @ApiBody({ type: AuthReauthDto })
  @ApiOkResponse({ type: SuccessResult })
  @HttpCode(200)
  @Post('reauth')
  async reauth(@Req() req: AuthenticatedRequest, @Body() dto: AuthReauthDto) {
    await this.authService.reauthenticate(req.user, dto.password, { req });
    return null;
  }

  @ApiOperation({
    summary: '用刷新令牌换取新的访问令牌',
    operationId: 'refresh'
  })
  @ApiBody({ type: AuthRefreshDto })
  @ApiOkResponse({ type: AuthLoginSuccessResponse })
  @Public()
  @Post('refresh')
  async refresh(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response, @Body() dto: AuthRefreshDto) {
    return this.authService.refresh({ req, res }, dto.refresh_token);
  }

  @ApiOperation({
    summary: '用户名密码登录',
    operationId: 'login'
  })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ type: AuthLoginSuccessResponse })
  @UseGuards(AuthGuard('local'))
  @Public()
  @Post('login')
  async login(@Request() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    return this.authService.login(req.user, { req, res, system: req.body.system });
  }

  @ApiOperation({
    summary: '手机验证码登录',
    operationId: 'loginBySmsCode'
  })
  @ApiOkResponse({ type: AuthLoginSuccessResponse })
  @Public()
  @Post('loginBySmsCode')
  async loginBySmsCode(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response, @Body() loginDto: LoginBySmsCodeDto) {
    return this.authService.loginBySmsCode(loginDto.mobile, loginDto.code, { req, res, system: loginDto.system });
  }

  @ApiOperation({
    summary: '微信登录',
    operationId: 'loginByWeixin'
  })
  @ApiOkResponse({ type: AuthLoginSuccessResponse })
  @Public()
  @Post('loginByWeixin')
  async loginByWeixin(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response, @Body() loginDto: LoginByWeixinDto) {
    return this.authService.loginByWeixin(loginDto, { req, res, system: loginDto.system });
  }

  @ApiOperation({
    summary: '微信小程序手机号登录',
    operationId: 'loginByWeixinMobile'
  })
  @ApiOkResponse({ type: AuthLoginSuccessResponse })
  @Public()
  @Post('loginByWeixinMobile')
  async loginByWeixinMobile(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response, @Body() loginDto: LoginByWeixinDto) {
    return this.authService.loginByWeixinMobile(loginDto, { req, res, system: loginDto.system });
  }

  @ApiOperation({
    summary: '类似oauth2的code登录',
    operationId: 'loginByCode'
  })
  @ApiOkResponse({ type: AuthLoginSuccessResponse })
  @Public()
  @Post('loginByCode')
  async loginByCode(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response, @Body() loginDto: LoginByCodeDto) {
    return this.authService.loginByCode(loginDto.code, { req, res, system: loginDto.system });
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '生成登录code',
    operationId: 'generateLoginCode'
  })
  @Get('authenticate')
  generateLoginCode(@Request() req: AuthenticatedRequest) {
    return this.authService.generateAuthCode(req.user.id);
  }
}
