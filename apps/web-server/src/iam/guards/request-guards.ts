import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { SecurityAuditService, AuditActions } from '../audit/security-audit.service';
import { CSRF_COOKIE, CSRF_HEADER, requestCookie, safeEqual } from '../http';
import { AUTH_ERROR_CODES, AuthSessionService, type RequestUser } from '../session/auth-session.service';

export type AuthenticatedRequest = Omit<Request, 'user'> & { user?: RequestUser };

export const CSRF_ERROR_CODE = 11013;
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

@Injectable()
export class ActiveUserGuard implements CanActivate {
  constructor(private readonly authSessionService: AuthSessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user?.id) {
      return true;
    }
    if (!(await this.authSessionService.assertAccountActive(request.user.id, request))) {
      throw this.authSessionService.authError(AUTH_ERROR_CODES.accountDisabled);
    }
    return true;
  }
}

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly audit: SecurityAuditService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user || request.user.authMode !== 'cookie' || SAFE_METHODS.includes(request.method)) {
      return true;
    }
    const header = request.headers[CSRF_HEADER];
    if (!safeEqual(requestCookie(request, CSRF_COOKIE), Array.isArray(header) ? header[0] : header)) {
      await this.audit.record(request, {
        action: AuditActions.accessDenied,
        result: 'denied',
        userId: request.user.id,
        sessionId: request.user.sessionId,
        reason: 'csrf',
        target: `${request.method} ${request.path}`,
        details: { mode: request.user.authMode }
      });
      throw new ForbiddenException({ message: '请求来源校验失败', code: CSRF_ERROR_CODE });
    }
    return true;
  }
}
