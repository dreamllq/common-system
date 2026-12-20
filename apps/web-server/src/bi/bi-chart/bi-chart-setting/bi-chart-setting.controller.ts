import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { BiChartSettingService } from './bi-chart-setting.service';
import { CreateBiChartSettingDto } from './dto/create-bi-chart-setting.dto';
import { UpdateBiChartSettingDto } from './dto/update-bi-chart-setting.dto';
import { BiChartSettingGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('bi_read')
@ApiTags('biChartSetting')
@UseInterceptors(new TransformInterceptor())
@Controller('bi/chart')
export class BiChartSettingController {
  constructor(private readonly biChartSettingService: BiChartSettingService) {}

  @ApiOperation({
    operationId: 'get',
    summary: '获取指定id信息' 
  })
  @ApiOkResponse({ type: BiChartSettingGetResponse })
  @ApiParam({ name: 'metaId' })
  @Get('meta/:metaId/setting')
  get(@Param('metaId') metaId) {
    return this.biChartSettingService.findOne(metaId);
  }
    
  @RequirePermissions('bi_write')
  @ApiOperation({
    operationId: 'create',
    summary: '创建' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @ApiParam({ name: 'metaId' })
  @Post('meta/:metaId/setting')
  create(@Param('metaId') metaId, @Body() dto: CreateBiChartSettingDto) {
    return this.biChartSettingService.create(metaId, { ...dto });
  }
    
  @RequirePermissions('bi_write')
  @ApiOperation({
    operationId: 'update',
    summary: '更新指定id' 
  })
  @ApiOkResponse({ type: SuccessResult })
  @ApiParam({ name: 'id' })
  @Put('setting/:id')
  update(@Param('id') id, @Body() dto: UpdateBiChartSettingDto) {
    return this.biChartSettingService.update(id, dto);
  }
}
