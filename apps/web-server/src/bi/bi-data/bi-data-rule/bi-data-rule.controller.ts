import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';

import { BiDataRuleService } from './bi-data-rule.service';
import { CreateBiDataRuleDto } from './dto/create-bi-data-rule.dto';
import { UpdateBiDataRuleDto } from './dto/update-bi-data-rule.dto';
import { BiDataRuleGetResponse } from './responses/get.res';
import { SuccessResult } from 'src/common-model';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('bi_read')
@ApiTags('biDataRule')
@UseInterceptors(new TransformInterceptor())
@Controller('bi/data')
export class BiDataRuleController {
  constructor(private readonly biDataRuleService: BiDataRuleService) {}

  @ApiOperation({
    operationId: 'get',
    summary: '获取指定id信息' 
  })
  @ApiOkResponse({ type: BiDataRuleGetResponse })
  @ApiParam({ name: 'metaId' })
  @Get('meta/:metaId/rule')
  get(@Param('metaId') metaId) {
    return this.biDataRuleService.findOne(metaId);
  }

  @RequirePermissions('bi_write')
  @ApiOperation({
    operationId: 'create',
    summary: '创建' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @ApiParam({ name: 'metaId' })
  @Post('meta/:metaId/rule')
  create(@Body() dto: CreateBiDataRuleDto, @Param('metaId') metaId: string) {
    return this.biDataRuleService.create(metaId, dto);
  }
    
  @RequirePermissions('bi_write')
  @ApiOperation({
    operationId: 'update',
    summary: '更新指定id' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @ApiParam({ name: 'id' })
  @Put('rule/:id')
  update(@Param('id') id:string, @Body() dto: UpdateBiDataRuleDto) {
    return this.biDataRuleService.update(id, dto);
  }
}
