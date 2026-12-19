import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, IsBoolean } from 'class-validator';
import { ToBoolean } from 'src/common/decorators/transforms.decorator';


export class ForumPostPaginateDto {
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
    title: string;

  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    sectionId: string;
  
  @ApiPropertyOptional()
  @ApiProperty()
  @Transform(({ value }) => value === 'true')
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    relationComments:boolean;

  @ApiPropertyOptional()
  @ApiProperty()
  @Transform(({ value }) => value === 'true')
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    relationSection: boolean;
    
  @ApiPropertyOptional()
  @ApiProperty()
  @Transform(({ value }) => value === 'true')
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    relationZans: boolean;
    
  @ApiPropertyOptional()
  @ApiProperty()
  @Transform(({ value }) => value === 'true')
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    relationCollects: boolean;
}