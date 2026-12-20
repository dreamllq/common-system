import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { MallGoodRelationService } from './mall-good-relation.service';
import { MallGoodRelationCreateDto } from './dtos/create.dto';
import { MallGoodRelationGetWidthFilter } from './dtos/get-width-filter.dto';
import { MallGoodRelationGetResponse } from './responses/get.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('mall_read')
@ApiTags('mallGoodRelation')
@UseInterceptors(new TransformInterceptor())
@Controller('mall/good-relation')
export class MallGoodRelationController {
  constructor(private readonly mallGoodRelationService: MallGoodRelationService) {}

  @RequirePermissions('mall_write')
  @ApiOperation({
    summary: '创建关系',
    operationId: 'create'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post()
  create(@Body() dto: MallGoodRelationCreateDto, @Req() req) {
    return this.mallGoodRelationService.create({
      goodId: dto.goodId,
      type: dto.type,
      userId: req.user.id
    });
  }

  @RequirePermissions('mall_delete')
  @ApiOperation({
    summary: '删除关系',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SuccessResult })
  @Delete(':id')
  remove(@Param('id') id) {
    return this.mallGoodRelationService.remove(id);
  }

  @ApiOperation({
    summary: '筛选一个关系',
    operationId: 'getWidthFilter'
  })
  @ApiOkResponse({ type: MallGoodRelationGetResponse })
  @Get('item')
  getWidthFilter(@Query() dto: MallGoodRelationGetWidthFilter) {
    return this.mallGoodRelationService.findOneWidthFilter(dto);
  }
}
