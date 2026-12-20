import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { HighRisk } from 'src/common/decorators/high-risk.decorator';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { IamIdentityProvider } from './iam-identity-provider.entity';
import {
  IDENTITY_PROVIDERS,
  type IdentityProviderKind,
} from './identity-provider';
import { IdentityService, type ProviderView } from './identity.service';

export class IdentityProviderUpdateDto {
  @ApiPropertyOptional({ description: '登录按钮上显示的名字' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;

  @ApiPropertyOptional({
    description: '启用后登录按钮出现；需要先填好 AppID 与 AppSecret',
  })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ description: 'AppID / ClientID / AppKey' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  clientId?: string;

  @ApiPropertyOptional({
    description: 'AppSecret / ClientSecret；不回显，留空表示不改',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  clientSecret?: string;

  @ApiPropertyOptional({ description: '申请的权限范围，留空用平台缺省值' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  scopes?: string;

  @ApiPropertyOptional({ description: '第一次见到的第三方账号是否自动注册' })
  @IsOptional()
  @IsBoolean()
  autoRegister?: boolean;

  @ApiPropertyOptional({ description: '回调地址，留空自动生成' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  redirectUri?: string;

  @ApiPropertyOptional({
    description:
      '覆盖接口地址（authorize / token / user），只在对接测试环境时使用；传空对象恢复缺省',
  })
  @IsOptional()
  @IsObject()
  endpoints?: Record<string, string> | null;
}

class ProviderListResponse extends SuccessResult<ProviderView[]> {
  @ApiProperty({ type: IamIdentityProvider, isArray: true })
  data: ProviderView[];
}

class ProviderResponse extends SuccessResult<ProviderView> {
  @ApiProperty({ type: IamIdentityProvider })
  data: ProviderView;
}

@ApiTags('authz')
@UseInterceptors(new TransformInterceptor())
@Controller('authz/identity-providers')
export class IdentityProviderController {
  constructor(private readonly identities: IdentityService) {}

  @ApiOperation({
    summary: '第三方登录平台的配置（不含密钥）',
    operationId: 'identityProviderList',
  })
  @ApiOkResponse({ type: ProviderListResponse })
  @RequirePermissions('identity_read')
  @Get()
  list(): Promise<ProviderView[]> {
    return this.identities.listProviders();
  }

  @ApiOperation({
    summary: '修改一个第三方登录平台的配置',
    operationId: 'identityProviderUpdate',
  })
  @ApiParam({ name: 'provider', enum: IDENTITY_PROVIDERS })
  @ApiBody({ type: IdentityProviderUpdateDto })
  @ApiOkResponse({ type: ProviderResponse })
  @RequirePermissions('identity_write')
  @HighRisk()
  @Put(':provider')
  update(
    @Param('provider') provider: IdentityProviderKind,
    @Body() dto: IdentityProviderUpdateDto,
  ): Promise<ProviderView> {
    return this.identities.updateProvider(provider, dto);
  }
}

export const identityProvidersList: readonly string[] = IDENTITY_PROVIDERS;
