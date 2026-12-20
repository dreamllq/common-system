import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, Req, Query } from '@nestjs/common';
import { AiAliyunAccountService } from './ai-aliyun-account.service';
import { CreateAiAliyunAccountDto } from './dto/create-ai-aliyun-account.dto';
import { UpdateAiAliyunAccountDto } from './dto/update-ai-aliyun-account.dto';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { DeleteSuccessResult, InsertSuccessResult, UpdateSuccessResult } from 'src/common-model';
import { AiAliyunAccountGetAllResponse } from './responses/get-all.res';
import { AiAliyunAccountPaginateResponse } from './responses/paginate.res';
import { AiAliyunAccountGetResponse } from './responses/get.res';
import { AiAliyunAccountPaginateDto } from './dto/paginate.dto';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('ai_read')
@ApiTags('ai-aliyun-account')
@UseInterceptors(new TransformInterceptor())
@Controller('ai/aliyun/account')
export class AiAliyunAccountController {
  constructor(private readonly aiAliyunAccountService: AiAliyunAccountService) {}

  @RequirePermissions('ai_write')
  @ApiOperation({
    summary: '新增阿里云账号信息',
    operationId: 'create'
  })
  @ApiOkResponse({ type: InsertSuccessResult })
  @Post()
  create(@Body() createAiAliyunAccountDto: CreateAiAliyunAccountDto, @Req() req) {
    return this.aiAliyunAccountService.create(createAiAliyunAccountDto, { creator: req.user.id });
  }

  @ApiOperation({
    summary: '获取所有阿里云账号信息',
    operationId: 'getAll'
  })
  @ApiOkResponse({ type: AiAliyunAccountGetAllResponse })
  @Get()
  findAll() {
    return this.aiAliyunAccountService.findAll();
  }

  @ApiOperation({
    summary: '获取分页阿里云账号信息',
    operationId: 'paginate'
  })
  @ApiOkResponse({ type: AiAliyunAccountPaginateResponse })
  @Get('paginate')
  paginate(@Query() dto: AiAliyunAccountPaginateDto) {
    return this.aiAliyunAccountService.paginate({
      pageNo: dto.pageNo,
      pageSize: dto.pageSize
    });
  }

  @ApiOperation({
    summary: '获取指定id百度账号信息',
    operationId: 'get' 
  })
  @ApiOkResponse({ type: AiAliyunAccountGetResponse })
  @ApiParam({ name: 'id' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.aiAliyunAccountService.findOne(id);
  }

  @RequirePermissions('ai_write')
  @ApiOperation({
    summary: '更新指定id阿里云账号信息',
    operationId: 'update'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: UpdateSuccessResult })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAiAliyunAccountDto: UpdateAiAliyunAccountDto) {
    return this.aiAliyunAccountService.update(id, updateAiAliyunAccountDto);
  }

  @RequirePermissions('ai_delete')
  @ApiOperation({
    summary: '删除阿里云账号信息',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: DeleteSuccessResult })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.aiAliyunAccountService.remove(id);
  }
}
