import { IsString, IsOptional, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ToStringArray } from 'src/common/decorators/transforms.decorator';

export class ForumPostCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    title: string;
  @ApiProperty()
  @IsOptional()
  @IsString()
    content: string;
  @ApiProperty({ type: [String] })
  @IsOptional()
  @ToStringArray()
  @IsArray()
  @IsString({ each: true })
    images: string[];
  @ApiProperty()
  @IsOptional()
  @IsString()
    sectionId: string;
}