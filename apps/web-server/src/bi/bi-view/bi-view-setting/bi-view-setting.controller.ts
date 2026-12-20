import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { BiViewSettingService } from './bi-view-setting.service';
import { CreateBiViewSettingDto } from './dto/create-bi-view-setting.dto';
import { UpdateBiViewSettingDto } from './dto/update-bi-view-setting.dto';
import { BiViewSettingGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
@RequirePermissions('bi_read')
@ApiTags('biViewSetting')
@UseInterceptors(new TransformInterceptor())
@Controller('bi/view')
export class BiViewSettingController {
  constructor(private readonly biViewSettingService: BiViewSettingService) {}
  
  @ApiOperation({
      operationId: 'get',
      summary: '获取指定id信息' 
    })
  @ApiOkResponse({ type: BiViewSettingGetResponse })
  @ApiParam({ name: 'metaId' })
  @Get('meta/:metaId/setting')
  get(@Param('metaId') metaId) {
    return this.biViewSettingService.findOne(metaId);
  }
      
    @RequirePermissions('bi_write')
    @ApiOperation({
      operationId: 'create',
      summary: '创建' 
    })
    @ApiOkResponse({ type: SuccessResult })
    @ApiParam({ name: 'metaId' })
    @Post('meta/:metaId/setting')
    create(@Param('metaId') metaId, @Body() dto: CreateBiViewSettingDto) {
      return this.biViewSettingService.create(metaId, { ...dto });
    }
      
    @RequirePermissions('bi_write')
    @ApiOperation({
      operationId: 'update',
      summary: '更新指定id' 
    })
    @ApiOkResponse({ type: SuccessResult })
    @ApiParam({ name: 'id' })
    @Put('setting/:id')
    update(@Param('id') id, @Body() dto: UpdateBiViewSettingDto) {
      return this.biViewSettingService.update(id, dto);
    }
}
