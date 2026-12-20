import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, Req, Query } from '@nestjs/common';
import { AiAliyunServiceService } from './ai-aliyun-service.service';
import { CreateAiAliyunServiceDto } from './dto/create-ai-aliyun-service.dto';
import { UpdateAiAliyunServiceDto } from './dto/update-ai-aliyun-service.dto';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { DeleteSuccessResult, InsertSuccessResult, UpdateSuccessResult } from 'src/common-model';
import { AiAliyunServiceGetAllResponse } from './responses/get-all.res';
import { AiAliyunServicePaginateDto } from './dto/paginate.dto';
import { AiAliyunServicePaginateResponse } from './responses/paginate.res';
import { AiAliyunServiceGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('ai_read')
@ApiTags('ai-aliyun-service')
@UseInterceptors(new TransformInterceptor())
@Controller('ai/aliyun/service')
export class AiAliyunServiceController {
  constructor(private readonly aiAliyunServiceService: AiAliyunServiceService) {}

  @RequirePermissions('ai_write')
  @ApiOperation({
    summary: '新增服务',
    operationId: 'create'
  })
  @ApiOkResponse({ type: InsertSuccessResult })
  @Post()
  create(@Body() createAiAliyunServiceDto: CreateAiAliyunServiceDto, @Req() req) {
    return this.aiAliyunServiceService.create(createAiAliyunServiceDto, { creator: req.user.id });
  }

  @ApiOperation({
    summary: '获取所有服务',
    operationId: 'getAll'
  })
  @ApiOkResponse({ type: AiAliyunServiceGetAllResponse })
  @Get()
  findAll() {
    return this.aiAliyunServiceService.findAll();
  }

  @ApiOperation({
    summary: '获取分页服务',
    operationId: 'paginate'
  })
  @ApiOkResponse({ type: AiAliyunServicePaginateResponse })
  @Get('paginate')
  paginate(@Query() dto: AiAliyunServicePaginateDto) {
    return this.aiAliyunServiceService.paginate({
      pageNo: dto.pageNo,
      pageSize: dto.pageSize
    });
  }

  @ApiOperation({
    summary: '获取指定id服务',
    operationId: 'get' 
  })
  @ApiOkResponse({ type: AiAliyunServiceGetResponse })
  @ApiParam({ name: 'id' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.aiAliyunServiceService.findOne(id);
  }

  @RequirePermissions('ai_write')
  @ApiOperation({
    summary: '更新指定id服务',
    operationId: 'update'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: UpdateSuccessResult })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAiAliyunServiceDto: UpdateAiAliyunServiceDto) {
    return this.aiAliyunServiceService.update(id, updateAiAliyunServiceDto);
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
    return this.aiAliyunServiceService.remove(id);
  }
}
