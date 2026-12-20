import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class UserResetPasswordDto {
  @ApiProperty({ description: '新密码，须满足口令策略' })
  @IsNotEmpty()
  @IsString()
  password: string;
}
