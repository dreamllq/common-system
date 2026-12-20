import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, Logger, Type } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from 'src/common/decorators/public.decorator';
import { PERMISSIONS_KEY } from 'src/common/decorators/permissions.decorator';
import { IS_AUTHENTICATED_ONLY_KEY } from 'src/common/decorators/authenticated-only.decorator';
import { SessionService } from 'src/session/session.service';
import { UsersService } from 'src/users/users.service';
import { AuditActions, SecurityAuditService } from 'src/iam/audit/security-audit.service';
import { AUTH_POLICY, type AuthPolicy } from 'src/iam/auth-policy';
import { PermissionCacheService } from 'src/iam/authz/permission-cache.service';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';

export const PERMISSION_DENIED_CODE = 11016;
export const PERMISSION_UNDECLARED_CODE = 11017;

@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);
  private readonly undeclaredNotices = new Set<string>();

  constructor(
    private reflector: Reflector,
    private usersService: UsersService,
    private sessionService: SessionService,
    private readonly audit: SecurityAuditService,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    private readonly cache: PermissionCacheService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()] as (Function | Type<unknown>)[];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) === true) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId: string | undefined = request.user?.id;
    if (!userId) {
      return false;
    }

    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets) ?? [];
    if (required.length === 0) {
      return this.handleUndeclared(request, userId, targets);
    }

    const resolved = await this.cache.resolve(userId, () => this.load(userId));
    const missing = required.filter(permission => !this.cache.allows(resolved, permission));
    if (missing.length === 0) {
      return true;
    }
    await this.audit.record(request, {
      action: AuditActions.accessDenied,
      result: 'denied',
      userId,
      sessionId: request.user?.sessionId,
      reason: `missing permission: ${missing.join(', ')}`,
      target: `${request.method} ${request.path}`,
      details: { required, route: `${request.method} ${this.routePattern(request)}` }
    });
    throw new ForbiddenException({ message: '没有访问权限', code: PERMISSION_DENIED_CODE });
  }

  private async load(userId: string) {
    const user = await this.usersService.findOne(userId);
    if (user?.isSuper === true) {
      return { super: true, permissions: [] };
    }
    return { super: false, permissions: await this.sessionService.getResources(userId) };
  }

  private async handleUndeclared(request: AuthenticatedRequest, userId: string, targets: (Function | Type<unknown>)[]): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_AUTHENTICATED_ONLY_KEY, targets) === true) {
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
      details: { route }
    });
    if (this.policy.strictPermissions) {
      throw new ForbiddenException({ message: '接口未登记访问权限', code: PERMISSION_UNDECLARED_CODE });
    }
    if (!this.undeclaredNotices.has(route)) {
      this.undeclaredNotices.add(route);
      this.logger.warn(`route ${route} declares neither a permission nor @Public() / @AuthenticatedOnly()`);
    }
    return true;
  }

  private routePattern(request: AuthenticatedRequest): string {
    return (request as unknown as { route?: { path?: string } }).route?.path ?? request.path ?? '';
  }
}
