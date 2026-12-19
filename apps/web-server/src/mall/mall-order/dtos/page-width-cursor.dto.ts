import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class MallOrderPageWidthCursorDto {
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    count: number;
  @ApiProperty()
  @IsOptional()
  @IsString()
    afterId: string;
}