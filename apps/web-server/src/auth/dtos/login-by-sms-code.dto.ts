import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LoginBySmsCodeDto {

  @ApiProperty({ description: '手机号' })
  @IsString()
  @IsNotEmpty()
    mobile: string;

  @ApiProperty({ description: '验证码' })
  @IsString()
  @IsNotEmpty()
    code: string;

  @ApiPropertyOptional({ description: '要登录的系统代码；缺省时取账号有权登录的第一个系统，密码登录优先控制台，其它登录优先客户端' })
  @IsOptional()
  @IsString()
    system?: string;
}
