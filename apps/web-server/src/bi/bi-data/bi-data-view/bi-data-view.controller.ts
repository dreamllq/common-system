import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { BiDataViewService } from './bi-data-view.service';
import { CreateBiDataViewDto } from './dto/create-bi-data-view.dto';
import { UpdateBiDataViewDto } from './dto/update-bi-data-view.dto';
import { BiDataViewGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('bi_read')
@ApiTags('biDataView')
@UseInterceptors(new TransformInterceptor())
@Controller('bi/data/view')
export class BiDataViewController {
  constructor(private readonly biDataViewService: BiDataViewService) {}

  @ApiOperation({
    operationId: 'get',
    summary: '数据数据预览' 
  })
  @ApiOkResponse({ type: BiDataViewGetResponse })
  @ApiParam({ name: 'metaId' })
  @Get(':metaId')
  get(@Param('metaId') metaId:string) {
    return this.biDataViewService.view(metaId);
  }
}
