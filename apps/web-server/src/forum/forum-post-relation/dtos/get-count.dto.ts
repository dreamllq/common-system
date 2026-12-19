import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ForumPostRelationTypeEnum } from '../forum-post-relation.type';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class ForumPostRelationGetCountDto {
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