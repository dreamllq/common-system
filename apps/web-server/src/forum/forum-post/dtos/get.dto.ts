import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { ToBoolean } from 'src/common/decorators/transforms.decorator';

export class ForumPostGetDto {
  @ApiPropertyOptional()
  @ApiProperty()
  @Transform(({ value }) => value === 'true')
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    relationComments: boolean;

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