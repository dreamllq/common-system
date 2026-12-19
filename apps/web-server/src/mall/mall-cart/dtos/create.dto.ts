import { IsString, IsOptional, IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class MallCartCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    goodId: string;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    count: number;
}