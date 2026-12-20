import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, Req, Query } from '@nestjs/common';
import { AiBaiduServiceService } from './ai-baidu-service.service';
import { CreateAiBaiduServiceDto } from './dto/create-ai-baidu-service.dto';
import { UpdateAiBaiduServiceDto } from './dto/update-ai-baidu-service.dto';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { DeleteSuccessResult, InsertSuccessResult, UpdateSuccessResult } from 'src/common-model';
import { AiBaiduServiceGetAllResponse } from './responses/get-all.res';
import { AiBaiduServicePaginateResponse } from './responses/paginate.res';
import { AiBaiduServicePaginateDto } from './dto/paginate.dto';
import { AiBaiduServiceGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('ai_read')
@ApiTags('ai-baidu-service')
@UseInterceptors(new TransformInterceptor())
@Controller('ai/baidu/service')
export class AiBaiduServiceController {
  constructor(private readonly aiBaiduServiceService: AiBaiduServiceService) {}

  @RequirePermissions('ai_write')
  @ApiOperation({
    summary: '新增服务',
    operationId: 'create'
  })
  @ApiOkResponse({ type: InsertSuccessResult })
  @Post()
  create(@Body() createAiBaiduServiceDto: CreateAiBaiduServiceDto, @Req() req) {
    return this.aiBaiduServiceService.create(createAiBaiduServiceDto, { creator: req.user.id });
  }

  @ApiOperation({
    summary: '获取所有服务',
    operationId: 'getAll'
  })
  @ApiOkResponse({ type: AiBaiduServiceGetAllResponse })
  @Get()
  findAll() {
    return this.aiBaiduServiceService.findAll();
  }

  @ApiOperation({
    summary: '获取分页服务',
    operationId: 'paginate'
  })
  @ApiOkResponse({ type: AiBaiduServicePaginateResponse })
  @Get('paginate')
  paginate(@Query() dto: AiBaiduServicePaginateDto) {
    return this.aiBaiduServiceService.paginate({
      pageNo: dto.pageNo,
      pageSize: dto.pageSize
    });
  }

  @ApiOperation({
    summary: '获取指定id服务',
    operationId: 'get' 
  })
  @ApiOkResponse({ type: AiBaiduServiceGetResponse })
  @ApiParam({ name: 'id' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.aiBaiduServiceService.findOne(id);
  }

  @RequirePermissions('ai_write')
  @ApiOperation({
    summary: '更新指定id服务',
    operationId: 'update'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: UpdateSuccessResult })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAiBaiduServiceDto: UpdateAiBaiduServiceDto) {
    return this.aiBaiduServiceService.update(id, updateAiBaiduServiceDto);
  }

  @RequirePermissions('ai_delete')
  @ApiOperation({
    summary: '删除服务',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: DeleteSuccessResult })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.aiBaiduServiceService.remove(id);
  }
}
