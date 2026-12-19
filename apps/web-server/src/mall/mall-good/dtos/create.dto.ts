import { IsString, IsOptional, IsNumber, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ToStringArray } from 'src/common/decorators/transforms.decorator';

export class MallGoodCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    title: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    desc: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    groupId: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    headimg: string;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    price: number;
  @ApiProperty({ type: [String] })
  @IsOptional()
  @ToStringArray()
  @IsArray()
  @IsString({ each: true })
    images: string[];
  @ApiProperty()
  @IsOptional()
  @IsString()
    detail: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    shopId: string;
}