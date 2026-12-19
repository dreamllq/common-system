import { IsString, IsOptional, IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class WeixinPayCenterGetPayParamsDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    out_trade_no: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    body:string; 
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    total_fee:number; 
  @ApiProperty()
  @IsOptional()
  @IsString()
    openid: string;
}