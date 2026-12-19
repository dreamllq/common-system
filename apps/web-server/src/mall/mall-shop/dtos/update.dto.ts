import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MallShopUpdateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    name: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    desc: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    headimg: string;
}