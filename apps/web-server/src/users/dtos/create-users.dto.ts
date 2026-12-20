import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { AccountKind } from 'src/iam/auth-policy';
import { IsArray, IsBoolean, IsIn, IsOptional, IsString, ArrayUnique } from 'class-validator';

export class CreateUsersDto {

  @ApiProperty({ description: '用户名' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
    username: string;

  @ApiProperty({ description: '昵称' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
    nickName: string;

  @ApiProperty({ description: '用户密码' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
    password: string;

  @ApiProperty()
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
    mobile: string;
    
  @ApiProperty()
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
    headimg: string;

  @ApiProperty({ description: '角色列表' })
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
    roleIds: string[];

  @ApiPropertyOptional({ description: '所属部门id' })
  @IsOptional()
  @IsString()
    deptId?: string;

  @ApiPropertyOptional({ enum: ['staff', 'customer'], description: '账号类型，缺省为员工' })
  @IsOptional()
  @IsIn(['staff', 'customer'])
    kind?: AccountKind;

  @ApiPropertyOptional({ description: '首次登录是否必须修改密码，设置了密码时缺省为 true' })
  @IsOptional()
  @IsBoolean()
    mustChangePassword?: boolean;

  @ApiPropertyOptional({ type: [String], description: '可以登录的系统代码；创建时不传则按账号类型给默认值（员工：控制台和客户端，客户：客户端）' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
    systemCodes?: string[];
}
