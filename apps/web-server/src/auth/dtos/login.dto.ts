import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LoginDto {

  @ApiProperty({ description: '用户名' })
  @IsString()
  @IsNotEmpty()
    username: string;

  @ApiProperty({ description: '用户密码' })
  @IsString()
  @IsNotEmpty()
    password: string;

  @ApiPropertyOptional({ description: '要登录的系统代码；缺省时取账号有权登录的第一个系统，密码登录优先控制台，其它登录优先客户端' })
  @IsOptional()
  @IsString()
    system?: string;
}
