import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class WeixinPlatformUserPaginateDto {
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
  @ApiProperty()
  @IsOptional()
  @IsString()
    weixinId: string;
}