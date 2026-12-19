import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UsersBindWeixinDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    appid: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    code: string;
}