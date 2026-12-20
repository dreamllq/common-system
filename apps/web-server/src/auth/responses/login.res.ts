import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SuccessResult } from 'src/common-model';

export class AuthTokens {
  @ApiProperty({ description: '访问令牌有效期，单位秒' })
    expires_in: number;

  @ApiPropertyOptional({ description: '访问令牌；Cookie 模式下通过 httpOnly Cookie 下发，不在响应体中返回' })
    access_token?: string;

  @ApiPropertyOptional({ description: '刷新令牌；仅 Bearer 模式返回' })
    refresh_token?: string;
}

export class AuthLoginSuccessResponse extends SuccessResult<AuthTokens> {
  @ApiProperty({ type: AuthTokens })
    data: AuthTokens;
}
