import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { MallGoodService } from './mall-good.service';
import { MallGoodCreateDto } from './dtos/create.dto';
import { MallGoodUpdateDto } from './dtos/update.dto';
import { MallGoodPaginateDto } from './dtos/paginate.dto';
import { MallGoodPaginateResponse } from './responses/paginate.res';
import { MallGoodGetResponse } from './responses/get.res';
import { MallGoodGetAllDto } from './dtos/get-all.dto';
import { MallGoodGetAllResponse } from './responses/get-all.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('mall_read')
@ApiTags('mallGood')
@UseInterceptors(new TransformInterceptor())
@Controller('mall/good')
export class MallGoodController {
  constructor(private readonly mallGoodService: MallGoodService) {}

  @RequirePermissions('mall_write')
  @ApiOperation({
    summary: '创建商品',
    operationId: 'create'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post()
  create(@Body() dto: MallGoodCreateDto, @Req() req) {
    return this.mallGoodService.create({
      creatorId: req.user.id,
      ...dto
    });
  }

  @RequirePermissions('mall_delete')
  @ApiOperation({
    summary: '删除商品',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SuccessResult })
  @Delete(':id')
  remove(@Param('id') id) {
    return this.mallGoodService.remove(id);
  }

  @RequirePermissions('mall_write')
  @ApiOperation({
    summary: '更新商品',
    operationId: 'update'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SuccessResult })
  @Put(':id')
  update(@Body() dto: MallGoodUpdateDto, @Param('id') id) {
    return this.mallGoodService.update(id, dto);
  }

  @ApiOperation({
    summary: '获取分页商品数据',
    operationId: 'paginate'
  })
  @ApiOkResponse({ type: MallGoodPaginateResponse })
  @Get('paginate')
  paginate(@Query() dto: MallGoodPaginateDto) {
    return this.mallGoodService.paginate({
      pageNo: dto.pageNo,
      pageSize: dto.pageSize
    }, {
      shopId: dto.shopId,
      title: dto.title || ''
    });
  }

  @ApiOperation({
    summary: '获取id商品数据',
    operationId: 'get'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: MallGoodGetResponse })
  @Get(':id')
  get(@Param('id') id) {
    return this.mallGoodService.findOne(id);
  }

  @ApiOperation({
    summary: '获取所有商品数据',
    operationId: 'getAll'
  })
  @ApiOkResponse({ type: MallGoodGetAllResponse })
  @Get()
  getAll(@Query() dto: MallGoodGetAllDto) {
    return this.mallGoodService.findAll({ shopId: dto.shopId });
  }
}
