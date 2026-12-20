import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { MallGoodCommentService } from './mall-good-comment.service';
import { MallGoodCommentCreateDto } from './dtos/create.dto';
import { MallGoodCommentPaginateWidthCursorDto } from './dtos/paginate-width-cursor.dto';
import { MallGoodCommentPaginateWidthCursorResponse } from './responses/paginate-width-cursor.res';
import { MallGoodCommentPaginateDto } from './dtos/paginate.dto';
import { MallGoodCommentPaginateResponse } from './responses/paginate.res';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@ApiTags('mallGoodComment')
@UseInterceptors(new TransformInterceptor())
@Controller('mall/good-comment')
export class MallGoodCommentController {
  constructor(private readonly mallGoodCommentService: MallGoodCommentService) {}

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '评论',
    operationId: 'create'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post()
  create(@Body() dto: MallGoodCommentCreateDto, @Req() req) {
    return this.mallGoodCommentService.create({
      creatorId: req.user.id,
      ...dto
    });
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '删除评论',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SuccessResult })
  @Delete(':id')
  remove(@Param('id') id) {
    return this.mallGoodCommentService.remove(id);
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '游标分页',
    operationId: 'paginateWidthCursor'
  })
  @ApiOkResponse({ type: MallGoodCommentPaginateWidthCursorResponse })
  @Get('pageByCursor')
  paginateWidthCursor(@Query() dto: MallGoodCommentPaginateWidthCursorDto, @Req() req) {
    return this.mallGoodCommentService.paginateWidthCursor({
      count: dto.count,
      afterId: dto.afterId
    }, { goodId: dto.goodId });
  }

  @RequirePermissions('mall_read')
  @ApiOperation({
    summary: '分页',
    operationId: 'paginate'
  })
  @ApiOkResponse({ type: MallGoodCommentPaginateResponse })
  @Get('page')
  paginate(@Query() dto: MallGoodCommentPaginateDto) {
    return this.mallGoodCommentService.paginate({
      pageNo: dto.pageNo,
      pageSize: dto.pageSize 
    }, { goodId: dto.goodId });
  }
}
