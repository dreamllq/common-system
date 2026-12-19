import { IsString, IsOptional, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ToStringArray } from 'src/common/decorators/transforms.decorator';

export class ForumCommentCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    content: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    postId: string;
  @ApiProperty({ type: [String] })
  @IsOptional()
  @ToStringArray()
  @IsArray()
  @IsString({ each: true })
    images: string[];
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    toCommentId?: string;
}