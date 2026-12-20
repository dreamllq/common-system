import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from 'src/common/decorators/public.decorator';
import { PERMISSIONS_KEY } from 'src/common/decorators/permissions.decorator';
import { SessionService } from 'src/session/session.service';
import { UsersService } from 'src/users/users.service';
import { AuditActions, SecurityAuditService } from 'src/iam/audit/security-audit.service';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';

export const PERMISSION_DENIED_CODE = 11016;

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private usersService: UsersService,
    private sessionService: SessionService,
    private readonly audit: SecurityAuditService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (isPublic) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId: string | undefined = request.user?.id;
    if (!userId) {
      return false;
    }

    const user = await this.usersService.findOne(userId);
    if (user?.isSuper === true) {
      return true;
    }

    const owned = await this.sessionService.getResources(userId);
    const missing = required.filter(permission => !owned.includes(permission));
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
      details: { required }
    });
    throw new ForbiddenException({ message: '没有访问权限', code: PERMISSION_DENIED_CODE });
  }
}
