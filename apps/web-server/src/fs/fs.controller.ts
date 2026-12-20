import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, Res, StreamableFile, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { DeleteSuccessResult, InsertSuccessResult, SuccessResult, UpdateSuccessResult } from 'src/common-model';
import { FsService } from './fs.service';
import { CreateFDto } from './dto/create-f.dto';
import { UpdateFDto } from './dto/update-f.dto';
import { FGetAllResponse } from './responses/get-all.res';
import { FGetResponse } from './responses/get.res';
import { GetAllFDto } from './dto/get-all-f.dto';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';

@RequirePermissions('fs_read')
@ApiTags('fs')
@UseInterceptors(new TransformInterceptor())
@Controller('fs')
export class FsController {
  constructor(private readonly fsService: FsService) {}

  @RequirePermissions('fs_write')
  @ApiOperation({
    summary: '新增服务',
    operationId: 'create'
  })
  @ApiOkResponse({ type: InsertSuccessResult })
  @Post()
  create(@Body() createFDto: CreateFDto, @Req() req) {
    return this.fsService.create(createFDto, { creator: req.user.id });
  }

  @ApiOperation({
    summary: '获取所有服务',
    operationId: 'getAll'
  })
  @ApiOkResponse({ type: FGetAllResponse })
  @Get()
  findAll(@Query() query: GetAllFDto) {
    return this.fsService.findAll(query);
  }

  @ApiOperation({
    summary: '获取子节点',
    operationId: 'getChildren'
  })
  @ApiOkResponse({ type: FGetAllResponse })
  @Get('children/:id')
  findChildren(@Param('id') id: string) {
    return this.fsService.findChildren(id);
  }

  @ApiOperation({
    summary: '获取指定id服务',
    operationId: 'get' 
  })
  @ApiOkResponse({ type: FGetResponse })
  @ApiParam({ name: 'id' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.fsService.findOne(id);
  }

  @RequirePermissions('fs_write')
  @ApiOperation({
    summary: '更新指定id服务',
    operationId: 'update'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: UpdateSuccessResult })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateFDto: UpdateFDto) {
    return this.fsService.update(id, updateFDto);
  }

  @RequirePermissions('fs_delete')
  @ApiOperation({
    summary: '删除服务',
    operationId: 'remove'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: DeleteSuccessResult })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.fsService.remove(id);
  }

  @RequirePermissions('fs_write')
  @ApiOperation({
    summary: '解压',
    operationId: 'unzip'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SuccessResult })
  @Post('unzip/:id')
  unzip(@Param('id') id: string, @Req() req) {
    return this.fsService.unzipFile(id, { creator: req.user.id });
  }

  @ApiOperation({
    summary: '获取祖先列表',
    operationId: 'getParentPath'
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: FGetAllResponse })
  @Get(':id/parents')
  parents(@Param('id') id: string) {
    return this.fsService.getParentPath(id);
  }

  @ApiOperation({
    summary: '导出图片',
    operationId: 'exportImage'
  })
  @ApiOkResponse({ type: SuccessResult })
  @Get('export/image')
  exportImage(@Query('url') url: string) {
    return this.fsService.exportImage(url);
  }
}
