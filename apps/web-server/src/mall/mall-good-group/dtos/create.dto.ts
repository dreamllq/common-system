import { IsString, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MallGoodGroupCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    name: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    headimg: string;
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    parentId?: string;
}