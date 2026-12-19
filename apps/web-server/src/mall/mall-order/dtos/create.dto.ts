import { IsString, IsOptional, IsNumber, IsArray, IsObject } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

class GoodInfo {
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

export class MallOrderCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    addressId: string;
  @ApiProperty({ type: [GoodInfo] })
  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
    goods: GoodInfo[];
}