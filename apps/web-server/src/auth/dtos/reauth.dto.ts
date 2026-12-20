import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class AuthReauthDto {
  @ApiProperty({ description: '当前账号的密码' })
  @IsNotEmpty()
  @IsString()
    password: string;
}
