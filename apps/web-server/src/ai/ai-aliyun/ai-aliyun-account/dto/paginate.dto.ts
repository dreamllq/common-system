import { IsNumber, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class AiAliyunAccountPaginateDto {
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
}