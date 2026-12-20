import {
  Controller,
  Get,
  HttpCode,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { Resource } from 'src/resources/resource.entity';
import { PermissionCacheService } from './permission-cache.service';
import { PermissionRegistryService } from './permission-registry.service';
import { RouteInventoryService } from './route-inventory.service';

export class RouteEntryResult {
  @ApiProperty({ description: 'HTTP 方法' })
  method: string;

  @ApiProperty({ description: '含全局前缀的路径' })
  path: string;

  @ApiProperty()
  controller: string;

  @ApiProperty()
  handler: string;

  @ApiProperty({
    enum: ['public', 'permission', 'authenticated-only', 'undeclared'],
  })
  declaration: string;

  @ApiProperty({ type: String, isArray: true })
  permissions: string[];
}

export const API_PREFIX = 'api';

class RouteInventoryList {
  @ApiProperty({ type: RouteEntryResult, isArray: true })
  list: RouteEntryResult[];

  @ApiProperty({
    description: '未声明访问规则的路由数量；严格模式下这些路由会被拒绝',
  })
  undeclared: number;
}

export class AuthzRouteInventoryResponse extends SuccessResult<RouteInventoryList> {
  @ApiProperty({ type: RouteInventoryList })
  data: RouteInventoryList;
}

export class AuthzPermissionCatalogueResponse extends SuccessResult<
  Resource[]
> {
  @ApiProperty({ type: Resource, isArray: true })
  data: Resource[];
}

@ApiTags('authz')
@UseInterceptors(new TransformInterceptor())
@Controller('authz')
export class AuthzController {
  constructor(
    private readonly inventory: RouteInventoryService,
    private readonly registry: PermissionRegistryService,
    private readonly cache: PermissionCacheService,
  ) {}

  @ApiOperation({
    summary: '访问规则清单：每条路由的访问声明',
    operationId: 'routeInventory',
  })
  @ApiOkResponse({ type: AuthzRouteInventoryResponse })
  @RequirePermissions('audit_read')
  @Get('routes')
  routeInventory() {
    const list = this.inventory.list(API_PREFIX);
    return {
      list,
      undeclared: list.filter((entry) => entry.declaration === 'undeclared')
        .length,
    };
  }

  @ApiOperation({
    summary: '按代码中的声明重新同步权限目录',
    operationId: 'syncPermissionRegistry',
  })
  @ApiOkResponse({ type: SuccessResult })
  @RequirePermissions('roles_update')
  @HttpCode(200)
  @Post('permissions/sync')
  async syncPermissionRegistry() {
    const result = await this.registry.synchronize();
    await this.cache.invalidateAll();
    return result;
  }

  @ApiOperation({
    summary: '权限目录（资源表）',
    operationId: 'permissionCatalogue',
  })
  @ApiOkResponse({ type: AuthzPermissionCatalogueResponse })
  @RequirePermissions('audit_read')
  @Get('permissions')
  permissionCatalogue() {
    return this.registry.catalogue();
  }

  @ApiOperation({
    summary: '清空权限解析缓存',
    operationId: 'invalidatePermissionCache',
  })
  @ApiOkResponse({ type: SuccessResult })
  @RequirePermissions('roles_update')
  @HttpCode(200)
  @Post('cache/invalidate')
  async invalidatePermissionCache() {
    await this.cache.invalidateAll();
    return null;
  }
}
