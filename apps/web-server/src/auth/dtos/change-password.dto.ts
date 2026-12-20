import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class AuthChangePasswordDto {
  @ApiProperty({ description: '当前密码' })
  @IsNotEmpty()
  @IsString()
  oldPassword: string;

  @ApiProperty({ description: '新密码，须满足口令策略且不能是最近用过的' })
  @IsNotEmpty()
  @IsString()
  newPassword: string;
}
