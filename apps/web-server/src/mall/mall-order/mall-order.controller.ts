import { Body, Controller, ForbiddenException, Get, Param, Post, Query, Req, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { MallOrderService } from './mall-order.service';
import { MallOrderCreateDto } from './dtos/create.dto';
import { MallOrderGetResponse } from './responses/get.res';
import { MallOrderPageWidthCursorDto } from './dtos/page-width-cursor.dto';
import { MallOrderPageWidthCursorResponse } from './responses/page-width-cursor.res';
import { MallOrderPaginateDto } from './dtos/paginate.dto';
import { MallOrderPaginateResponse } from './responses/paginate.res';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { DataScoped } from 'src/common/decorators/data-scoped.decorator';
import { MaskSensitiveFields } from 'src/common/decorators/mask-sensitive-fields.decorator';
import { UsersService } from 'src/users/users.service';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';

@ApiTags('mallOrder')
@UseInterceptors(new TransformInterceptor())
@Controller('mall/order')
export class MallOrderController {
  constructor(
    private readonly mallOrderService: MallOrderService,
    private readonly usersService: UsersService
  ) {}

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '创建订单',
    operationId: 'create'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post()
  create(@Body() dto: MallOrderCreateDto, @Req() req) {
    return this.mallOrderService.create({
      addressId: dto.addressId,
      creatorId: req.user.id,
      goods: dto.goods
    });
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '订单登录用户游标分页',
    operationId: 'paginateWidthCursorSession'
  })
  @ApiOkResponse({ type: MallOrderPageWidthCursorResponse })
  @Get('pageByCursor/session')
  paginateWidthCursorSession(@Query() dto: MallOrderPageWidthCursorDto, @Req() req) {
    return this.mallOrderService.paginateWidthCursor({
      count: dto.count,
      afterId: dto.afterId
    }, { creatorId: req.user.id });
  }

  @ApiOperation({
    summary: '订单分页',
    operationId: 'paginate'
  })
  @ApiOkResponse({ type: MallOrderPaginateResponse })
  @RequirePermissions('mall_read')
  @DataScoped()
  @MaskSensitiveFields()
  @Get('page')
  paginate(@Query() dto: MallOrderPaginateDto, @Req() req: AuthenticatedRequest) {
    return this.mallOrderService.paginate({
      pageNo: dto.pageNo,
      pageSize: dto.pageSize
    }, req);
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '获取订单',
    operationId: 'get'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: MallOrderGetResponse })
  @Get(':id')
  async get(@Param('id') id, @Req() req) {
    const order = await this.mallOrderService.findOne(id);
    if (!order) {
      return order;
    }
    if (order.creator.id !== req.user.id && !(await this.usersService.isSuper(req.user.id))) {
      throw new ForbiddenException();
    }
    return order;
  }
}
