import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MallGoodGroupUpdateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    name: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    headimg: string;
}