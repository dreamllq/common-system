import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { ConditionsDto } from './conditions.dto';
import { DataScopeDto } from './scope.dto';

export class GrantRuleDto {
  @ApiProperty({ description: '权限键，必须在该角色的权限列表中' })
  @IsString()
  @IsNotEmpty()
  resourceKey: string;

  @ApiPropertyOptional({
    type: ConditionsDto,
    description:
      '授权级条件：只写需要覆盖的维度，某个维度传 null 表示该维度不限制，不写的维度沿用角色级条件',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ConditionsDto)
  conditions?: ConditionsDto;

  @ApiPropertyOptional({
    type: DataScopeDto,
    description: '授权级数据范围，整体替换角色级数据范围',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => DataScopeDto)
  scope?: DataScopeDto;
}
