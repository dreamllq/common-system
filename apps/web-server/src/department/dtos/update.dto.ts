import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

export class DepartmentUpdateDto {
  @ApiPropertyOptional({ description: '部门名称' })
  @IsOptional()
  @IsString()
  @Length(1, 64)
  name?: string;

  @ApiPropertyOptional({
    nullable: true,
    description: '上级部门id，传 null 移到根级',
  })
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @ApiPropertyOptional({ description: '同级排序，小的在前' })
  @IsOptional()
  @IsInt()
  sort?: number;

  @ApiPropertyOptional({
    nullable: true,
    description: '行政区划代码，传 null 清除',
  })
  @IsOptional()
  @IsString()
  @Length(1, 12)
  areaCode?: string | null;

  @ApiPropertyOptional({
    description: '是否启用；停用后不能再把成员或下级部门归入其中',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
