import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { SuccessResult } from 'src/common-model';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { Department } from './department.entity';
import { DepartmentService } from './department.service';
import { DepartmentCreateDto } from './dtos/create.dto';
import { DepartmentUpdateDto } from './dtos/update.dto';
import {
  DepartmentGetAllResponse,
  DepartmentGetResponse,
  DepartmentGetTreeResponse,
} from './responses/tree.res';

@ApiTags('department')
@UseInterceptors(new TransformInterceptor())
@Controller('department')
export class DepartmentController {
  constructor(private readonly departments: DepartmentService) {}

  @ApiOperation({
    summary: '部门树，含各部门的成员数',
    operationId: 'getTree',
  })
  @ApiOkResponse({ type: DepartmentGetTreeResponse })
  @RequirePermissions('department_read')
  @Get('tree')
  tree(): Promise<Department[]> {
    return this.departments.findTree();
  }

  @ApiOperation({
    summary: '全部部门，平铺',
    operationId: 'getAll',
  })
  @ApiOkResponse({ type: DepartmentGetAllResponse })
  @RequirePermissions('department_read')
  @Get()
  findAll(): Promise<Department[]> {
    return this.departments.findAll();
  }

  @ApiOperation({
    summary: '获取指定id的部门',
    operationId: 'get',
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: DepartmentGetResponse })
  @RequirePermissions('department_read')
  @Get(':id')
  async get(@Param('id') id: string): Promise<Department> {
    const department = await this.departments.findOne(id);
    if (!department) {
      throw new NotFoundException({ message: '部门不存在' });
    }
    return department;
  }

  @ApiOperation({
    summary: '创建部门',
    operationId: 'create',
  })
  @ApiOkResponse({ type: DepartmentGetResponse })
  @RequirePermissions('department_write')
  @Post()
  create(@Body() dto: DepartmentCreateDto): Promise<Department> {
    return this.departments.create(dto);
  }

  @ApiOperation({
    summary: '更新部门，可改名称、排序、区域、启用状态与上级',
    operationId: 'update',
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: DepartmentGetResponse })
  @RequirePermissions('department_write')
  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() dto: DepartmentUpdateDto,
  ): Promise<Department> {
    return this.departments.update(id, dto);
  }

  @ApiOperation({
    summary: '删除部门，须没有下级部门且没有成员',
    operationId: 'remove',
  })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ type: SuccessResult })
  @RequirePermissions('department_delete')
  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.departments.remove(id);
    return null;
  }
}
