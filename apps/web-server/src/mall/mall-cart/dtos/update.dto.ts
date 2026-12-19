import { IsNumber, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ToBoolean } from 'src/common/decorators/transforms.decorator';

export class MallCartUpdateDto {
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
    count?: number;
    
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    checked?: boolean;
}