import { ApiOperation, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';

export class UserUpdateDto {
  @ApiProperty({ description: '角色列表' })
  @IsArray()
    roleIds: string[];

  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    username:string;

  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    nickName: string;

  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    mobile: string;
  
  @ApiProperty()
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
    headimg: string;
  @ApiPropertyOptional({ description: '账号是否启用；停用后其全部会话立即失效' })
  @IsOptional()
  @IsBoolean()
    isActive: boolean;
}