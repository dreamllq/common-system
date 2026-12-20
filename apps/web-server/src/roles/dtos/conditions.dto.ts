import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsValidNetwork, IsValidTimeZone } from 'src/iam/authz/abac/validators';
import type { Weekday } from 'src/iam/authz/abac/conditions';

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export class TimeWindowDto {
  @ApiPropertyOptional({
    enum: [1, 2, 3, 4, 5, 6, 7],
    isArray: true,
    description: '生效的星期，1 是周一、7 是周日，缺省为每天',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsIn([1, 2, 3, 4, 5, 6, 7], { each: true })
  days?: Weekday[];

  @ApiProperty({ description: '开始时间 HH:mm' })
  @IsString()
  @Matches(CLOCK)
  from: string;

  @ApiProperty({
    description: '结束时间 HH:mm，早于开始时间表示跨夜，相同表示全天',
  })
  @IsString()
  @Matches(CLOCK)
  to: string;
}

export class TimeConditionDto {
  @ApiProperty({
    type: [TimeWindowDto],
    description: '允许访问的时段，命中任意一个即通过',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TimeWindowDto)
  windows: TimeWindowDto[];

  @ApiPropertyOptional({
    description: '时区，缺省取服务配置 LWS_AUTH_TIMEZONE',
  })
  @IsOptional()
  @IsString()
  @IsValidTimeZone()
  timeZone?: string;
}

export class IpConditionDto {
  @ApiPropertyOptional({
    type: [String],
    description: '允许的地址或网段；为空表示不限制',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsValidNetwork({ each: true })
  allow?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: '禁止的地址或网段，优先于允许列表',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsValidNetwork({ each: true })
  deny?: string[];
}

export class ConditionsDto {
  @ApiPropertyOptional({
    nullable: true,
    type: TimeConditionDto,
    description: '访问时段',
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @ValidateNested()
  @Type(() => TimeConditionDto)
  time?: TimeConditionDto | null;

  @ApiPropertyOptional({
    nullable: true,
    type: IpConditionDto,
    description: '来源网络',
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @ValidateNested()
  @Type(() => IpConditionDto)
  ip?: IpConditionDto | null;

  @ApiPropertyOptional({
    nullable: true,
    type: [String],
    description: '来源系统代码',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  systems?: string[] | null;
}
