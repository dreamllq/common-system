import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class MallGoodPaginateDto {
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    pageNo: number;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    pageSize: number;
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    shopId: string;
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    title: string;
}