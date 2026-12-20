import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors } from '@nestjs/common';
import { AiServiceTypeService } from './ai-service-type.service';
import { CreateAiServiceTypeDto } from './dto/create-ai-service-type.dto';
import { UpdateAiServiceTypeDto } from './dto/update-ai-service-type.dto';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { AiServiceTypeGetAllResponse } from './responses/get-all.res';
import { DeleteSuccessResult, InsertSuccessResult, UpdateSuccessResult } from 'src/common-model';
import { AiServiceTypeGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('ai_read')
@ApiTags('ai-common-service-type')
@UseInterceptors(new TransformInterceptor())
@Controller('ai/common/service-type')
export class AiServiceTypeController {
  constructor(private readonly aiServiceTypeService: AiServiceTypeService) {}

  @RequirePermissions('ai_write')
  @ApiOperation({
    summary: '新增服务类型',
    operationId: 'create'
  })
  @ApiOkResponse({ type: InsertSuccessResult })
  @Post()
  create(@Body() createAiServiceTypeDto: CreateAiServiceTypeDto) {
    return this.aiServiceTypeService.create(createAiServiceTypeDto);
  }

  @ApiOperation({
    summary: '获取所有ai服务类型',
    operationId: 'getAll'
  })
  @ApiOkResponse({ type: AiServiceTypeGetAllResponse })
  @Get()
  findAll() {
    return this.aiServiceTypeService.findAll();
  }

  @ApiOperation({
    summary: '获取指定id服务类型',
    operationId: 'get' 
  })
  @ApiOkResponse({ type: AiServiceTypeGetResponse })
  @ApiParam({ name: 'id' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.aiServiceTypeService.findOne(id);
  }

  @RequirePermissions('ai_write')
  @ApiOperation({
    summary: '更新指定id服务类型',
    operationId: 'update'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: UpdateSuccessResult })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAiServiceTypeDto: UpdateAiServiceTypeDto) {
    return this.aiServiceTypeService.update(id, updateAiServiceTypeDto);
  }

  @RequirePermissions('ai_delete')
  @ApiOperation({
    summary: '删除服务类型',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: DeleteSuccessResult })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.aiServiceTypeService.remove(id);
  }
}
