import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_EXEMPT_FROM_PASSWORD_CHANGE_KEY } from 'src/common/decorators/exempt-from-password-change.decorator';
import { IS_HIGH_RISK_KEY } from 'src/common/decorators/high-risk.decorator';
import { IS_PUBLIC_KEY } from 'src/common/decorators/public.decorator';
import type { Request } from 'express';
import { SecurityAuditService, AuditActions } from '../audit/security-audit.service';
import { CSRF_COOKIE, CSRF_HEADER, requestCookie, safeEqual } from '../http';
import { AUTH_ERROR_CODES, AuthSessionService, type RequestUser } from '../session/auth-session.service';
import type { EffectiveScope } from '../authz/abac/scope';
import { AUTH_POLICY, type AuthPolicy } from '../auth-policy';

export interface RequestAuthz {
  scope: EffectiveScope;
  roleIds: string[];
  deptId: string | null;
}

export type AuthenticatedRequest = Omit<Request, 'user'> & { user?: RequestUser; authz?: RequestAuthz };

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

export const PASSWORD_CHANGE_REQUIRED_CODE = 11019;

@Injectable()
export class PasswordChangeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: SecurityAuditService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.user?.mustChangePassword !== true) {
      return true;
    }
    const targets = [context.getHandler(), context.getClass()];
    const allowed =
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) === true ||
      this.reflector.getAllAndOverride<boolean>(IS_EXEMPT_FROM_PASSWORD_CHANGE_KEY, targets) === true;
    if (allowed) {
      return true;
    }
    await this.audit.record(request, {
      action: AuditActions.accessDenied,
      result: 'denied',
      userId: request.user.id,
      sessionId: request.user.sessionId,
      reason: 'password change pending',
      target: `${request.method} ${request.path}`
    });
    throw new ForbiddenException({ message: '请先修改密码后再继续操作', code: PASSWORD_CHANGE_REQUIRED_CODE });
  }
}

export const STEP_UP_REQUIRED_CODE = 11025;

@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: SecurityAuditService,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (!this.policy.highRiskRequired || this.reflector.getAllAndOverride<boolean>(IS_HIGH_RISK_KEY, targets) !== true) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user?.id || isFreshlyAuthenticated(user, this.policy.highRiskWindowSeconds)) {
      return true;
    }
    await this.audit.record(request, {
      action: AuditActions.accessDenied,
      result: 'denied',
      userId: user.id,
      sessionId: user.sessionId,
      reason: 'step-up required',
      target: `${request.method} ${request.path}`
    });
    throw new ForbiddenException({ message: '请先验证身份', code: STEP_UP_REQUIRED_CODE });
  }
}

export const isFreshlyAuthenticated = (user: RequestUser, windowSeconds: number, now: number = Date.now()): boolean =>
  typeof user.authenticatedAt === 'number' && user.authenticatedAt > 0 && now - user.authenticatedAt <= windowSeconds * 1000;
