import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, Query, Req } from '@nestjs/common';
import { AiBaiduSessionService } from './ai-baidu-session.service';
import { CreateAiBaiduSessionDto } from './dto/create-ai-baidu-session.dto';
import { UpdateAiBaiduSessionDto } from './dto/update-ai-baidu-session.dto';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { DeleteSuccessResult, InsertSuccessResult, UpdateSuccessResult } from 'src/common-model';
import { AiBaiduSessionGetAllResponse } from './responses/get-all.res';
import { AiBaiduSessionPaginateResponse } from './responses/paginate.res';
import { AiBaiduSessionPaginateDto } from './dto/paginate.dto';
import { AiBaiduSessionGetResponse } from './responses/get.res';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';

@AuthenticatedOnly()
@AuthenticatedOnly()
@ApiTags('ai-baidu-session')
@UseInterceptors(new TransformInterceptor())
@Controller('ai/baidu/session')
export class AiBaiduSessionController {
  constructor(private readonly aiBaiduSessionService: AiBaiduSessionService) {}

  @ApiOperation({
    summary: '新增会话',
    operationId: 'create'
  })
  @ApiOkResponse({ type: InsertSuccessResult })
  @Post()
  create(@Body() createAiBaiduSessionDto: CreateAiBaiduSessionDto, @Req() req) {
    return this.aiBaiduSessionService.create(createAiBaiduSessionDto, { creator: req.user.id });
  }

  @ApiOperation({
    summary: '获取所有会话',
    operationId: 'getAll'
  })
  @ApiOkResponse({ type: AiBaiduSessionGetAllResponse })
  @Get()
  findAll() {
    return this.aiBaiduSessionService.findAll();
  }

  @ApiOperation({
    summary: '获取分页会话',
    operationId: 'paginate'
  })
  @ApiOkResponse({ type: AiBaiduSessionPaginateResponse })
  @Get('paginate')
  paginate(@Query() dto: AiBaiduSessionPaginateDto) {
    return this.aiBaiduSessionService.paginate({
      pageNo: dto.pageNo,
      pageSize: dto.pageSize
    });
  }

  @ApiOperation({
    summary: '获取指定id会话',
    operationId: 'get' 
  })
  @ApiOkResponse({ type: AiBaiduSessionGetResponse })
  @ApiParam({ name: 'id' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.aiBaiduSessionService.findOne(id);
  }

  @ApiOperation({
    summary: '更新指定id会话',
    operationId: 'update'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: UpdateSuccessResult })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAiBaiduSessionDto: UpdateAiBaiduSessionDto) {
    return this.aiBaiduSessionService.update(id, updateAiBaiduSessionDto);
  }

  @ApiOperation({
    summary: '删除服务',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: DeleteSuccessResult })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.aiBaiduSessionService.remove(id);
  }
}
