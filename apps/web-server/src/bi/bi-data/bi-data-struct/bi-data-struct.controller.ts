import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';

import { BiDataStructService } from './bi-data-struct.service';
import { CreateBiDataStructDto } from './dto/create-bi-data-struct.dto';
import { UpdateBiDataStructDto } from './dto/update-bi-data-struct.dto';
import { BiDataStructGetAllResponse } from './responses/get-all.res';
import { SuccessResult } from 'src/common-model';
import { BiDataStructGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('bi_read')
@ApiTags('biDataStruct')
@UseInterceptors(new TransformInterceptor())
@Controller('bi/data')
export class BiDataStructController {
  constructor(private readonly biDataStructService: BiDataStructService) {}

  @ApiOperation({
    operationId: 'getAll',
    summary: '获取所有信息' 
  })
  @ApiOkResponse({ type: BiDataStructGetAllResponse })
  @ApiParam({ name: 'metaId' })
  @Get('meta/:metaId/struct')
  getAll(@Param('metaId') metaId) {
    return this.biDataStructService.findAll(metaId);
  }
  
  @ApiOperation({
    operationId: 'get',
    summary: '获取指定id信息' 
  })
  @ApiOkResponse({ type: BiDataStructGetResponse })
  @ApiParam({ name: 'id' })
  @Get('struct/:id')
  get(@Param('id') id) {
    return this.biDataStructService.findOne(id);
  }

  @RequirePermissions('bi_write')
  @ApiOperation({
    operationId: 'create',
    summary: '创建' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post('meta/:metaId/struct')
  create(@Body() dto: CreateBiDataStructDto, @Req() req, @Param('metaId') metaId: string) {
    return this.biDataStructService.create(metaId, dto);
  }

  @RequirePermissions('bi_delete')
  @ApiOperation({
    operationId: 'remove',
    summary: '删除指定id' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @ApiParam({ name: 'id' })
  @Delete('struct/:id')
  remove(@Param('id') id) {
    return this.biDataStructService.remove(id);
  }
  
  @RequirePermissions('bi_write')
  @ApiOperation({
    operationId: 'update',
    summary: '更新指定id' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @ApiParam({ name: 'id' })
  @Put('struct/:id')
  update(@Param('id') id, @Body() dto: UpdateBiDataStructDto) {
    return this.biDataStructService.update(id, dto);
  }
}
