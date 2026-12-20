import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  Type,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from 'src/common/decorators/public.decorator';
import { PERMISSIONS_KEY } from 'src/common/decorators/permissions.decorator';
import { IS_AUTHENTICATED_ONLY_KEY } from 'src/common/decorators/authenticated-only.decorator';
import {
  AuditActions,
  SecurityAuditService,
  clientAddress,
} from 'src/iam/audit/security-audit.service';
import { AUTH_POLICY, type AuthPolicy } from 'src/iam/auth-policy';
import { PermissionCacheService } from 'src/iam/authz/permission-cache.service';
import { GrantLoaderService } from 'src/iam/authz/abac/grant-loader.service';
import {
  DIMENSION_LABELS,
  type ConditionContext,
  type ConditionFailure,
} from 'src/iam/authz/abac/conditions';
import { EVERYTHING } from 'src/iam/authz/abac/scope';
import {
  decide,
  type Decision,
  type GrantView,
} from 'src/iam/authz/abac/decide';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';
import { SYSTEM_CONSOLE } from 'src/iam/authz/system/system.service';

export const PERMISSION_DENIED_CODE = 11016;
export const PERMISSION_UNDECLARED_CODE = 11017;
export const PERMISSION_CONDITIONS_CODE = 11023;
export const CONSOLE_ONLY_CODE = 11028;

const DEFAULT_SYSTEM = 'console';

const describeFailure = (failure: ConditionFailure): string =>
  `${DIMENSION_LABELS[failure.dimension as keyof typeof DIMENSION_LABELS] ?? failure.dimension}：${failure.reason}`;

const describeBlocked = (view: GrantView): string =>
  `${view.roleName}（${view.failures.map(describeFailure).join('；')}）`;

@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);
  private readonly undeclaredNotices = new Set<string>();

  constructor(
    private reflector: Reflector,
    private readonly grants: GrantLoaderService,
    private readonly audit: SecurityAuditService,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    private readonly cache: PermissionCacheService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()] as (
      Function | Type<unknown>
    )[];
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) === true
    ) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId: string | undefined = request.user?.id;
    if (!userId) {
      return false;
    }

    const required =
      this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets) ??
      [];
    if (required.length === 0) {
      return this.handleUndeclared(request, userId, targets);
    }

    if (request.user?.system && request.user.system !== SYSTEM_CONSOLE) {
      await this.audit.record(request, {
        action: AuditActions.accessDenied,
        result: 'denied',
        userId,
        sessionId: request.user.sessionId,
        reason: `a session of the system "${request.user.system}" may not call console routes`,
        target: `${request.method} ${request.path}`,
        details: { required, route: `${request.method} ${this.routePattern(request)}` },
      });
      throw new ForbiddenException({
        message: '该接口属于控制台，请从控制台登录',
        code: CONSOLE_ONLY_CODE,
      });
    }

    const resolved = await this.cache.resolve(userId, () =>
      this.grants.load(userId),
    );
    if (resolved.super) {
      request.authz = {
        scope: EVERYTHING,
        roleIds: [],
        deptId: resolved.deptId ?? null,
      };
      return true;
    }

    const decision = decide(resolved, required, this.conditionContext(request));
    if (decision.allowed) {
      request.authz = {
        scope: decision.scope,
        roleIds: [...new Set(decision.matched.map((view) => view.roleId))],
        deptId: resolved.deptId ?? null,
      };
      return true;
    }

    const route = `${request.method} ${this.routePattern(request)}`;
    const ungranted = decision.missing.filter(
      (key) => !decision.blocked.some((view) => view.permission === key),
    );
    const blockedByConditions = decision.blocked.length > 0;
    await this.audit.record(request, {
      action: AuditActions.accessDenied,
      result: 'denied',
      userId,
      sessionId: request.user?.sessionId,
      reason: this.denialReason(ungranted, decision),
      target: `${request.method} ${request.path}`,
      details: {
        required,
        route,
        blocked: decision.blocked.map((view) => ({
          role: view.roleName,
          permission: view.permission,
          failures: view.failures,
        })),
      },
    });
    if (blockedByConditions && ungranted.length === 0) {
      throw new ForbiddenException({
        message: '不满足角色的访问条件',
        code: PERMISSION_CONDITIONS_CODE,
        details: { reason: decision.blocked.map(describeBlocked).join('；') },
      });
    }
    throw new ForbiddenException({
      message: '没有访问权限',
      code: PERMISSION_DENIED_CODE,
    });
  }

  private conditionContext(request: AuthenticatedRequest): ConditionContext {
    return {
      now: new Date(),
      ip: clientAddress(request),
      system: request.user?.system ?? DEFAULT_SYSTEM,
      timeZone: this.policy.timeZone,
    };
  }

  private denialReason(ungranted: string[], decision: Decision): string {
    const parts: string[] = [];
    if (ungranted.length > 0) {
      parts.push(`missing permission: ${ungranted.join(', ')}`);
    }
    if (decision.blocked.length > 0) {
      parts.push(
        `role conditions failed: ${decision.blocked.map(describeBlocked).join('；')}`,
      );
    }
    return parts.join('；') || 'no permission';
  }

  private async handleUndeclared(
    request: AuthenticatedRequest,
    userId: string,
    targets: (Function | Type<unknown>)[],
  ): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(
        IS_AUTHENTICATED_ONLY_KEY,
        targets,
      ) === true
    ) {
      return true;
    }
    const route = `${request.method} ${this.routePattern(request)}`;
    await this.audit.record(request, {
      action: AuditActions.accessDenied,
      result: 'denied',
      userId,
      sessionId: request.user?.sessionId,
      reason: 'undeclared route',
      target: `${request.method} ${request.path}`,
      details: { route },
    });
    if (this.policy.strictPermissions) {
      throw new ForbiddenException({
        message: '接口未登记访问权限',
        code: PERMISSION_UNDECLARED_CODE,
      });
    }
    if (!this.undeclaredNotices.has(route)) {
      this.undeclaredNotices.add(route);
      this.logger.warn(
        `route ${route} declares neither a permission nor @Public() / @AuthenticatedOnly()`,
      );
    }
    return true;
  }

  private routePattern(request: AuthenticatedRequest): string {
    return (
      (request as unknown as { route?: { path?: string } }).route?.path ??
      request.path ??
      ''
    );
  }
}
