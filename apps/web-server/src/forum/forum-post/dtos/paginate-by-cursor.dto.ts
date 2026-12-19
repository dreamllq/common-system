import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsString, IsOptional, IsNumber, IsBoolean } from 'class-validator';
import { ToBoolean } from 'src/common/decorators/transforms.decorator';


export class ForumPostPaginateByCursorDto {
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    versionId:string;
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    pageSize: number;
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