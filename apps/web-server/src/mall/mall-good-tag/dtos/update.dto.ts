import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MallGoodTagUpdateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    desc: string;
}