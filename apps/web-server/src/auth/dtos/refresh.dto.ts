import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class AuthRefreshDto {
  @ApiPropertyOptional({ description: '刷新令牌；浏览器会话通过 httpOnly Cookie 携带，无需传入' })
  @IsOptional()
  @IsString()
    refresh_token?: string;
}
