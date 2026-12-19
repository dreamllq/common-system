import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class ForumSectionPaginateDto {
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    pageNo:number;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    pageSize: number;
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    name: string;
}