import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AuthzExplainQueryDto {
  @ApiProperty({ description: '权限键' })
  @IsNotEmpty()
  @IsString()
  permission: string;

  @ApiPropertyOptional({
    description: '要解释的账号，缺省为本人；解释他人需要 audit_read',
  })
  @IsOptional()
  @IsString()
  userId?: string;
}
