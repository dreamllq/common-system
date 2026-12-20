import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class AuditQueryDto {
  @ApiPropertyOptional({ description: '页码，从 1 开始' })
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @IsOptional()
    pageNo: number;

  @ApiPropertyOptional({ description: '每页条数' })
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(200)
  @IsOptional()
    pageSize: number;

  @ApiPropertyOptional({ description: '账号 id' })
  @IsString()
  @IsOptional()
    userId: string;

  @ApiPropertyOptional({ description: '起始时间（含）' })
  @IsISO8601()
  @IsOptional()
    from: string;

  @ApiPropertyOptional({ description: '结束时间（含）' })
  @IsISO8601()
  @IsOptional()
    to: string;
}

export class AuditSecurityQueryDto extends AuditQueryDto {
  @ApiPropertyOptional({ description: '事件类型，如 login.success' })
  @IsString()
  @MaxLength(64)
  @IsOptional()
    action: string;

  @ApiPropertyOptional({ description: '结果：success、failure、denied' })
  @IsString()
  @MaxLength(16)
  @IsOptional()
    result: string;
}

export class AuditRequestQueryDto extends AuditQueryDto {
  @ApiPropertyOptional({ description: 'HTTP 方法' })
  @IsString()
  @MaxLength(10)
  @IsOptional()
    method: string;

  @ApiPropertyOptional({ description: '路径（部分匹配）' })
  @IsString()
  @MaxLength(200)
  @IsOptional()
    path: string;
}
