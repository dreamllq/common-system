import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Length } from 'class-validator';

export class DepartmentCreateDto {
  @ApiProperty({ description: '部门名称' })
  @IsString()
  @Length(1, 64)
  name: string;

  @ApiPropertyOptional({ description: '上级部门id，缺省为根部门' })
  @IsOptional()
  @IsString()
  parentId?: string;

  @ApiPropertyOptional({ description: '同级排序，小的在前，缺省 0' })
  @IsOptional()
  @IsInt()
  sort?: number;

  @ApiPropertyOptional({ description: '行政区划代码' })
  @IsOptional()
  @IsString()
  @Length(1, 12)
  areaCode?: string;
}
