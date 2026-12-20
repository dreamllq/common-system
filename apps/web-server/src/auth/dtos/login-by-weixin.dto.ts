import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class LoginByWeixinDto {
  @ApiProperty()
  @IsString()
    appid: string;
    
  @ApiProperty()
  @IsString()
    code: string;

  @ApiPropertyOptional({ description: '要登录的系统代码；缺省时取账号有权登录的第一个系统，密码登录优先控制台，其它登录优先客户端' })
  @IsOptional()
  @IsString()
    system?: string;
}
