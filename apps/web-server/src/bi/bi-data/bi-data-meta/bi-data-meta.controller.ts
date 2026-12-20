import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { BiDataMetaService } from './bi-data-meta.service';
import { CreateBiDataMetaDto } from './dto/create-bi-data-meta.dto';
import { UpdateBiDataMetaDto } from './dto/update-bi-data-meta.dto';
import { BiDataMetaGetAllResponse } from './responses/get-all.res';
import { SuccessResult } from 'src/common-model';
import { BiDataMetaGetResponse } from './responses/get.res';
import { BiDataMetaPaginateResponse } from './responses/paginate.res';
import { PaginateBiDataMetaDto } from './dto/paginate.dto';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { DataScoped } from 'src/common/decorators/data-scoped.decorator';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';

@RequirePermissions('bi_read')
@ApiTags('biDataMeta')
@UseInterceptors(new TransformInterceptor())
@Controller('bi/data/meta')
export class BiDataMetaController {
  constructor(private readonly biDataMetaService: BiDataMetaService) {}

  @ApiOperation({
    operationId: 'getAll',
    summary: '获取所有信息' 
  })
  @ApiOkResponse({ type: BiDataMetaGetAllResponse })
  @DataScoped()
  @Get()
  getAll(@Req() req: AuthenticatedRequest) {
    return this.biDataMetaService.findAll(req);
  }

  @ApiOperation({
    operationId: 'get',
    summary: '获取指定id信息' 
  })
  @ApiOkResponse({ type: BiDataMetaGetResponse })
  @ApiParam({ name: 'id' })
  @DataScoped()
  @Get(':id')
  get(@Param('id') id, @Req() req: AuthenticatedRequest) {
    return this.biDataMetaService.findOne(id, req);
  }

  @RequirePermissions('bi_write')
  @ApiOperation({
    operationId: 'create',
    summary: '创建' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post()
  create(@Body() dto: CreateBiDataMetaDto, @Req() req) {
    return this.biDataMetaService.create({
      ...dto,
      creatorId: req.user.id
    });
  }

  @RequirePermissions('bi_delete')
  @ApiOperation({
    operationId: 'remove',
    summary: '删除指定id' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @ApiParam({ name: 'id' })
  @DataScoped()
  @Delete(':id')
  remove(@Param('id') id, @Req() req: AuthenticatedRequest) {
    return this.biDataMetaService.remove(id, req);
  }

  @RequirePermissions('bi_write')
  @ApiOperation({
    operationId: 'update',
    summary: '更新指定id' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @ApiParam({ name: 'id' })
  @DataScoped()
  @Put(':id')
  update(@Param('id') id, @Body() dto: UpdateBiDataMetaDto, @Req() req: AuthenticatedRequest) {
    return this.biDataMetaService.update(id, dto, req);
  }

  @ApiOperation({
    operationId: 'paginate',
    summary: '板块分页数据' 
  })
  @ApiOkResponse({ type: BiDataMetaPaginateResponse })
  @DataScoped()
  @Get('page/all')
  async paginate(@Query() dto: PaginateBiDataMetaDto, @Req() req: AuthenticatedRequest) {
    return this.biDataMetaService.paginate({
      pageNo: dto.pageNo,
      pageSize: dto.pageSize
    }, { name: dto.name || '' }, req);
  }
}
