import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ForumPostRelationTypeEnum } from '../forum-post-relation.type';
import { IsNumber, IsOptional, IsEnum, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class ForumPostRelationPaginateDto {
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
  @ApiProperty({ enum: ForumPostRelationTypeEnum })
  @IsOptional()
  @IsEnum(ForumPostRelationTypeEnum)
    type:ForumPostRelationTypeEnum;
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    postId: string;
}