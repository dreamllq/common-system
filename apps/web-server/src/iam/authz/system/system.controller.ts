import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';
import { HighRisk } from 'src/common/decorators/high-risk.decorator';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import type { AuthenticatedRequest } from '../../guards/request-guards';
import { IamSystem, SYSTEM_KINDS, type SystemKind } from './iam-system.entity';
import { SystemService } from './system.service';

export class SystemCreateDto {
  @ApiProperty({
    description: '系统代码，小写字母、数字、中划线',
    example: 'crm',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[a-z0-9][a-z0-9-]*$/)
  code: string;

  @ApiProperty({ description: '系统名称' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  name: string;

  @ApiProperty({ enum: SYSTEM_KINDS })
  @IsIn(SYSTEM_KINDS)
  kind: SystemKind;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  desc?: string;
}

export class SystemUpdateDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  desc?: string;

  @ApiProperty({
    required: false,
    description: '停用后不能再登录，也不能把账号或角色归入其中',
  })
  @IsOptional()
  isActive?: boolean;
}

class SystemListResponse extends SuccessResult<IamSystem[]> {
  @ApiProperty({ type: [IamSystem] })
  data: IamSystem[];
}

class SystemResponse extends SuccessResult<IamSystem> {
  @ApiProperty({ type: IamSystem })
  data: IamSystem;
}

@ApiTags('authz')
@UseInterceptors(new TransformInterceptor())
@Controller('authz/systems')
export class SystemController {
  constructor(private readonly systems: SystemService) {}

  @ApiOperation({ summary: '全部系统', operationId: 'listSystems' })
  @ApiOkResponse({ type: SystemListResponse })
  @RequirePermissions('system_read')
  @Get()
  findAll(): Promise<IamSystem[]> {
    return this.systems.findAll();
  }

  @ApiOperation({ summary: '当前账号可以登录的系统', operationId: 'mySystems' })
  @ApiOkResponse({ type: SystemListResponse })
  @AuthenticatedOnly()
  @Get('mine')
  async mine(@Req() req: AuthenticatedRequest): Promise<IamSystem[]> {
    return this.systems.grantsOf(req.user!.id);
  }

  @ApiOperation({ summary: '登记一个外部系统', operationId: 'createSystem' })
  @ApiOkResponse({ type: SystemResponse })
  @RequirePermissions('system_write')
  @Post()
  create(@Body() dto: SystemCreateDto): Promise<IamSystem> {
    return this.systems.create(dto);
  }

  @ApiOperation({
    summary: '改名、改描述、启用或停用',
    operationId: 'updateSystem',
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SystemResponse })
  @RequirePermissions('system_write')
  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() dto: SystemUpdateDto,
  ): Promise<IamSystem> {
    return this.systems.update(id, dto);
  }

  @ApiOperation({
    summary: '删除一个没有角色和账号在用的外部系统',
    operationId: 'removeSystem',
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SuccessResult })
  @RequirePermissions('system_delete')
  @HighRisk()
  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.systems.remove(id);
    return null;
  }
}
