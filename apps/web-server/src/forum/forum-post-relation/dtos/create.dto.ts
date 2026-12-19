import { ApiProperty } from '@nestjs/swagger';
import { ForumPostRelationTypeEnum } from '../forum-post-relation.type';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class ForumPostRelationCreateDto {
  @ApiProperty({ enum: ForumPostRelationTypeEnum })
  @IsOptional()
  @IsEnum(ForumPostRelationTypeEnum)
    type: ForumPostRelationTypeEnum;
  @ApiProperty()
  @IsOptional()
  @IsString()
    postId: string;
}