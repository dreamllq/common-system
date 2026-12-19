import { IsArray, IsString, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ToStringArray, ToBoolean } from 'src/common/decorators/transforms.decorator';

export class MallCartBatchUpdateDto {
  @ApiProperty({ type: [String] })
  @IsOptional()
  @ToStringArray()
  @IsArray()
  @IsString({ each: true })
    ids:string[];
  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
    checked?: boolean;
}