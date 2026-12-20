import { Body, Controller, Delete, Get, Param, Post, Put, Query, Session, UseInterceptors, Request, Req } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { DeleteSuccessResult, InsertSuccessResult, SuccessResult, UpdateSuccessResult } from 'src/common-model';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { IPaginationResult } from 'src/types';
import { CreateUsersDto } from './dtos/create-users.dto';
import { UsersPaginateDto } from './dtos/paginate.dto';
import { UserUpdateDto } from './dtos/update.dto';
import { UserGetAllSuccessResponse } from './responses/get-all.res';
import { UserGetSuccessResponse } from './responses/get.res';
import { UsersPaginateSuccessResponse } from './responses/paginate.res';
import { User } from './user.entity';
import { UsersService } from './users.service';
import { UsersBindWeixinDto } from './dtos/bind-weixin.dto';
import { UsersBindMobileDto } from './dtos/bind-mobile.dto';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { UsersBindUsernameDto } from './dtos/bind-username.dto';
import { UserResetPasswordDto } from './dtos/reset-password.dto';
import { DataScoped } from 'src/common/decorators/data-scoped.decorator';
import { HighRisk } from 'src/common/decorators/high-risk.decorator';
import { MaskSensitiveFields } from 'src/common/decorators/mask-sensitive-fields.decorator';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';

@ApiTags('users')
@UseInterceptors(new TransformInterceptor())
@Controller('users')
export class UsersController {
  constructor(private readonly userService: UsersService) {}

  @ApiOperation({
    summary: '获取所有用户数据',
    operationId: 'getAll' 
  })
  @ApiOkResponse({ type: UserGetAllSuccessResponse })
  @RequirePermissions('users_read')
  @DataScoped()
  @MaskSensitiveFields()
  @Get()
  async findAll(@Req() req: AuthenticatedRequest) {
    return await this.userService.findAll(req); 
  }

  @ApiOperation({
    summary: '获取分页用户数据',
    operationId: 'paginate'
  })
  @ApiOkResponse({ type: UsersPaginateSuccessResponse })
  @RequirePermissions('users_read')
  @DataScoped()
  @MaskSensitiveFields()
  @Get('page')
  async paginate(@Query() usersPaginateDto: UsersPaginateDto, @Req() req: AuthenticatedRequest): Promise<IPaginationResult<User>> {
    return this.userService.paginate({
      pageNo: usersPaginateDto.pageNo,
      pageSize: usersPaginateDto.pageSize 
    }, { username: usersPaginateDto.username || '' }, req);
  }

  @ApiOperation({
    summary: '创建用户',
    operationId: 'create' 
  })
  @ApiOkResponse({ type: InsertSuccessResult })
  @RequirePermissions('users_create')
  @Post()
  create(@Body() createUsersDto: CreateUsersDto) {
    return this.userService.create(createUsersDto);
  }

  @ApiOperation({
    summary: '删除用户',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: DeleteSuccessResult })
  @RequirePermissions('users_delete')
  @DataScoped()
  @HighRisk()
  @Delete(':id')
  async remove(@Param('id') id, @Req() req: AuthenticatedRequest) {
    return this.userService.remove(id, req);
  }

  @ApiOperation({
    summary: '获取指定id的用户数据',
    operationId: 'get'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: UserGetSuccessResponse })
  @RequirePermissions('users_read')
  @DataScoped()
  @MaskSensitiveFields()
  @Get(':id')
  get(@Param('id') id, @Req() req: AuthenticatedRequest):Promise<User> {
    return this.userService.findScoped(id, req);
  }


  @ApiOperation({
    summary: '修改指定id的用户数据',
    operationId: 'update'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: UpdateSuccessResult })
  @RequirePermissions('users_update')
  @DataScoped()
  @Put(':id')
  async update(@Param('id') id, @Body() userUpdateDto:UserUpdateDto, @Req() req: AuthenticatedRequest) {
    return this.userService.update(id, userUpdateDto, req);
  }

  @ApiOperation({
    summary: '重置指定用户的密码：重置后其已有会话全部失效，下次登录须先修改密码',
    operationId: 'resetPassword'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SuccessResult })
  @RequirePermissions('users_update')
  @DataScoped()
  @HighRisk()
  @Put(':id/password')
  async resetPassword(@Param('id') id, @Body() dto: UserResetPasswordDto, @Req() req: AuthenticatedRequest) {
    await this.userService.resetPassword(id, dto.password, req);
    return null;
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '绑定微信用户',
    operationId: 'bindWeixinSession'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post('bindWeixinSession')
  bindWeixinSession(@Body() dto: UsersBindWeixinDto, @Req() req) {
    return this.userService.bindWeixin(req.user.id, dto.appid, dto.code);
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '绑定手机号',
    operationId: 'bindMobileSession'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post('bindMobileSession')
  bindMobileSession(@Body() dto: UsersBindMobileDto, @Req() req) {
    return this.userService.bindMobile(req.user.id, dto.mobile, dto.code);
  }

  @AuthenticatedOnly()
  @ApiOperation({
    summary: '绑定小程序手机号',
    operationId: 'bindMpMobileSession'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post('bindMpMobileSession')
  bindMpMobileSession(@Body() dto: UsersBindWeixinDto, @Req() req) {
    return this.userService.bindMpMobile(req.user.id, dto.appid, dto.code);
  }


  @AuthenticatedOnly()
  @ApiOperation({
    summary: '绑定用户名',
    operationId: 'bindUsernameSession'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Post('bindUsernameSession')
  bindUsernameSession(@Body() dto: UsersBindUsernameDto, @Req() req) {
    return this.userService.bindUsername(req.user.id, dto.username, dto.password);
  }
}
