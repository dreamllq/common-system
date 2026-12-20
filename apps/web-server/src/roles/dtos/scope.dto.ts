import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  DEPT_SCOPE_LABELS,
  DEPT_SCOPE_TYPES,
  type DeptScopeType,
} from 'src/iam/authz/abac/scope';

export class DataScopeDto {
  @ApiProperty({
    enum: DEPT_SCOPE_TYPES,
    description: Object.entries(DEPT_SCOPE_LABELS)
      .map(([type, label]) => `${type} ${label}`)
      .join('，'),
  })
  @IsIn(DEPT_SCOPE_TYPES)
  dept: DeptScopeType;

  @ApiPropertyOptional({
    type: [String],
    description: '自定义部门 id，dept 为 custom 时必填',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  deptIds?: string[];
}
