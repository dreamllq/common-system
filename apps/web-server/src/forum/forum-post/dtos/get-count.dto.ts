import { IsString, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ForumPostGetCountDto {
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    sectionId: string;
}