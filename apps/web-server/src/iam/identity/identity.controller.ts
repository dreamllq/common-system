import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Public } from 'src/common/decorators/public.decorator';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';
import { SuccessResult } from 'src/common-model';
import type { AuthenticatedRequest } from '../guards/request-guards';
import {
  IdentityService,
  type IdentityState,
  type ProviderView,
} from './identity.service';
import {
  IDENTITY_PROVIDERS,
  type IdentityProviderKind,
} from './identity-provider';
import { IssuedTokens } from '../session/auth-session.service';

class EnabledProvider {
  @ApiProperty({ enum: IDENTITY_PROVIDERS })
  provider: string;

  @ApiProperty()
  name: string;
}

class EnabledProvidersResponse extends SuccessResult<EnabledProvider[]> {
  @ApiProperty({ type: EnabledProvider, isArray: true })
  data: EnabledProvider[];
}

class AuthorizationUrlResult {
  @ApiProperty({
    description:
      '把浏览器重定向到这个地址，由第三方完成认证后带 code 与 state 回来',
  })
  url: string;

  @ApiProperty()
  state: string;
}

class AuthorizationUrlResponse extends SuccessResult<AuthorizationUrlResult> {
  @ApiProperty({ type: AuthorizationUrlResult })
  data: AuthorizationUrlResult;
}

export class IdentityAuthorizeQueryDto {
  @ApiPropertyOptional({
    enum: ['login', 'bind'],
    description: 'login 登录（缺省）；bind 为当前登录人绑定第三方账号',
  })
  @IsOptional()
  @IsIn(['login', 'bind'])
  mode?: 'login' | 'bind';

  @ApiPropertyOptional({
    description: '登录目标系统代码，缺省按账号已授权的系统取',
  })
  @IsOptional()
  @IsString()
  system?: string;

  @ApiPropertyOptional({
    description: '第三方回调完成后回到本站的路径，须以 / 开头',
  })
  @IsOptional()
  @IsString()
  returnTo?: string;
}

export class IdentityLoginDto {
  @ApiProperty({ enum: IDENTITY_PROVIDERS })
  @IsIn(IDENTITY_PROVIDERS)
  provider: IdentityProviderKind;

  @ApiProperty({ description: '第三方回调带回的授权码' })
  @IsNotEmpty()
  @IsString()
  code: string;

  @ApiProperty({ description: '从 authorize-url 取到的 state' })
  @IsNotEmpty()
  @IsString()
  state: string;
}

@ApiTags('auth')
@UseInterceptors(new TransformInterceptor())
@Controller('auth/identity')
export class IdentityController {
  constructor(private readonly identities: IdentityService) {}

  @ApiOperation({
    summary: '启用了的第三方登录平台',
    operationId: 'identityProviders',
  })
  @ApiOkResponse({ type: EnabledProvidersResponse })
  @Public()
  @Get('providers')
  async providers() {
    return this.identities.enabledProviders();
  }

  @ApiOperation({
    summary: '第三方授权地址：把浏览器重定向过去，回来时带 code 与 state',
    operationId: 'identityAuthorizeUrl',
  })
  @ApiOkResponse({ type: AuthorizationUrlResponse })
  @Public()
  @Get(':provider/authorize-url')
  async authorizeUrl(
    @Param('provider') provider: IdentityProviderKind,
    @Query() query: IdentityAuthorizeQueryDto,
  ) {
    return this.identities.begin({
      provider,
      mode: 'login',
      system: query.system,
      returnTo: query.returnTo,
    });
  }

  @ApiOperation({
    summary: '为当前登录人绑定第三方账号的授权地址',
    operationId: 'identityBindUrl',
  })
  @ApiOkResponse({ type: AuthorizationUrlResponse })
  @AuthenticatedOnly()
  @Get(':provider/bind-url')
  async bindUrl(
    @Param('provider') provider: IdentityProviderKind,
    @Query() query: IdentityAuthorizeQueryDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.identities.begin({
      provider,
      mode: 'bind',
      returnTo: query.returnTo,
      userId: req.user!.id,
    });
  }

  @ApiOperation({
    summary: '第三方回调：校验 state、换取账号，登录或绑定后重定向回本站',
    operationId: 'identityCallback',
  })
  @Public()
  @Get(':provider/callback')
  async callback(
    @Param('provider') _provider: IdentityProviderKind,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ) {
    const target = await this.identities.handleCallback(
      { code, state },
      req,
      res,
    );
    res.redirect(302, target);
  }

  @ApiOperation({
    summary: '用第三方回调带回的授权码登录（由前端接住回调时使用）',
    operationId: 'identityLogin',
  })
  @ApiBody({ type: IdentityLoginDto })
  @ApiOkResponse({ type: Object })
  @Public()
  @Post('login')
  async login(
    @Body() dto: IdentityLoginDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.identities.login(dto, req, res);
  }

  @ApiOperation({
    summary: '当前登录人绑定的第三方账号',
    operationId: 'myIdentities',
  })
  @ApiOkResponse({ type: SuccessResult })
  @AuthenticatedOnly()
  @Get('mine')
  async mine(@Req() req: AuthenticatedRequest) {
    return this.identities.listForUser(req.user!.id);
  }

  @ApiOperation({
    summary: '解绑一个第三方账号；不能解绑最后一种登录方式',
    operationId: 'unbindIdentity',
  })
  @ApiOkResponse({ type: SuccessResult })
  @AuthenticatedOnly()
  @Delete('mine/:id')
  async unbind(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    await this.identities.unbind(req.user!.id, id, req);
    return null;
  }
}
