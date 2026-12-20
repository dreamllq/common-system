import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ConditionsDto } from './conditions.dto';
import { DataScopeDto } from './scope.dto';
import { GrantRuleDto } from './grant-rule.dto';

export class CreateRolesDto {
  @ApiProperty({ description: '角色名称' })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @ApiProperty({ description: '角色描述' })
  @IsOptional()
  @IsString()
  desc: string;

  @ApiProperty({ description: '角色关联资源id列表' })
  @IsArray()
  resourceIds: string[];

  @ApiPropertyOptional({
    nullable: true,
    type: ConditionsDto,
    description: '角色级访问条件，对该角色的所有授权生效',
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @ValidateNested()
  @Type(() => ConditionsDto)
  conditions?: ConditionsDto | null;

  @ApiPropertyOptional({
    nullable: true,
    type: DataScopeDto,
    description: '角色级数据范围',
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @ValidateNested()
  @Type(() => DataScopeDto)
  scope?: DataScopeDto | null;

  @ApiPropertyOptional({
    type: [GrantRuleDto],
    description: '授权级规则，传了就整体替换该角色已有的规则',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique((rule) => rule.resourceKey)
  @ValidateNested({ each: true })
  @Type(() => GrantRuleDto)
  rules?: GrantRuleDto[];

  @ApiPropertyOptional({ nullable: true, description: '角色所属的系统代码，缺省为 console；传 null 表示对所有系统生效' })
  @IsOptional()
  @IsString()
    system?: string | null;
}
