import { ApiOperation, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';
import type { AccountKind } from 'src/iam/auth-policy';

export class UserUpdateDto {
  @ApiProperty({ description: '角色列表' })
  @IsArray()
    roleIds: string[];

  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    username:string;

  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    nickName: string;

  @ApiPropertyOptional()
  @ApiProperty()
  @IsOptional()
  @IsString()
    mobile: string;
  
  @ApiProperty()
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
    headimg: string;
  @ApiPropertyOptional({ description: '账号是否启用；停用后其全部会话立即失效' })
  @IsOptional()
  @IsBoolean()
    isActive: boolean;

  @ApiPropertyOptional({ nullable: true, description: '所属部门id，传 null 移出部门' })
  @IsOptional()
  @IsString()
    deptId?: string | null;

  @ApiPropertyOptional({ enum: ['staff', 'customer'], description: '账号类型；改为客户时不能带角色' })
  @IsOptional()
  @IsIn(['staff', 'customer'])
    kind?: AccountKind;
}
