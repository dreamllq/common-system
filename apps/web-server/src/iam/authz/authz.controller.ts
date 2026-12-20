import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { SuccessResult } from 'src/common-model';
import { Resource } from 'src/resources/resource.entity';
import type { AuthenticatedRequest } from '../guards/request-guards';
import {
  AuthzExplainService,
  type Explanation,
} from './abac/authz-explain.service';
import { AuthzExplainQueryDto } from './dtos/explain.dto';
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

  @ApiProperty({
    description: '该路由是否按角色的数据范围过滤数据或校验归属',
  })
  dataScoped: boolean;

  @ApiProperty({ description: '高风险操作：需要最近验证过密码' })
  highRisk: boolean;

  @ApiProperty({ description: '响应里的敏感字段按权限脱敏' })
  masksSensitiveFields: boolean;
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

class ExplanationFailureResult {
  @ApiProperty()
  dimension: string;

  @ApiProperty()
  reason: string;
}

class ExplanationContextResult {
  @ApiProperty({ nullable: true })
  ip: string | null;

  @ApiProperty()
  system: string;

  @ApiProperty()
  timeZone: string;
}

class ExplanationRoleResult {
  @ApiProperty()
  roleId: string;

  @ApiProperty()
  roleName: string;

  @ApiProperty({ description: '该角色是否授予了这个权限' })
  granted: boolean;

  @ApiProperty({
    type: Object,
    nullable: true,
    description: '合并后的访问条件',
  })
  conditions: Record<string, unknown> | null;

  @ApiProperty({ type: Object, nullable: true, description: '生效的数据范围' })
  scope: Record<string, unknown> | null;

  @ApiProperty({ description: '该角色当前是否放行' })
  allowed: boolean;

  @ApiProperty({ type: [ExplanationFailureResult] })
  failures: ExplanationFailureResult[];
}

export class AuthzExplanationResult {
  @ApiProperty()
  userId: string;

  @ApiProperty()
  permission: string;

  @ApiProperty()
  allowed: boolean;

  @ApiProperty()
  super: boolean;

  @ApiProperty()
  evaluatedAt: string;

  @ApiProperty({ type: ExplanationContextResult })
  context: ExplanationContextResult;

  @ApiProperty({ type: Object, description: '该权限当前生效的数据范围' })
  scope: Record<string, unknown>;

  @ApiProperty({ type: [ExplanationRoleResult] })
  roles: ExplanationRoleResult[];
}

export class AuthzExplainResponse extends SuccessResult<Explanation> {
  @ApiProperty({ type: AuthzExplanationResult })
  data: Explanation;
}

@ApiTags('authz')
@UseInterceptors(new TransformInterceptor())
@Controller('authz')
export class AuthzController {
  constructor(
    private readonly inventory: RouteInventoryService,
    private readonly registry: PermissionRegistryService,
    private readonly cache: PermissionCacheService,
    private readonly explain: AuthzExplainService,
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
    summary:
      '解释某个账号为什么能用或不能用某个权限：逐个角色给出命中的条件与未通过的原因',
    operationId: 'explainPermission',
  })
  @ApiQuery({ name: 'permission', description: '权限键' })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: '要解释的账号，缺省为本人；解释他人需要 audit_read',
  })
  @ApiOkResponse({ type: AuthzExplainResponse })
  @AuthenticatedOnly()
  @Get('explain')
  async explainPermission(
    @Req() req: AuthenticatedRequest,
    @Query() query: AuthzExplainQueryDto,
  ): Promise<Explanation> {
    const target = query.userId || req.user!.id;
    if (
      target !== req.user!.id &&
      !(await this.explain.holdsPermission(
        req.user!.id,
        'audit_read',
        this.explain.context(req),
      ))
    ) {
      throw new ForbiddenException({
        message: '没有访问权限',
        code: 11016,
      });
    }
    return this.explain.explain(
      target,
      query.permission,
      this.explain.context(req),
    );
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
