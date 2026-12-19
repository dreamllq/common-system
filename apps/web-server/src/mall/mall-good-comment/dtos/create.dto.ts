import { IsString, IsOptional, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ToStringArray } from 'src/common/decorators/transforms.decorator';

export class MallGoodCommentCreateDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
    goodId: string;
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
}