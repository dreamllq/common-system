import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { IamAuditEvent, type AuditResult } from './iam-audit-event.entity';
import { normalizeAddress } from '../authz/abac/conditions';

export const AuditActions = {
  loginSuccess: 'login.success',
  loginFailure: 'login.failure',
  logout: 'logout',
  tokenRefresh: 'token.refresh',
  refreshTokenReused: 'token.refresh_reused',
  sessionRevoked: 'session.revoked',
  accessDenied: 'access.denied',
  accountDisabled: 'account.disabled',
  passwordChanged: 'password.changed',
  passwordReset: 'password.reset',
  reauthSuccess: 'reauth.success',
  reauthFailure: 'reauth.failure',
  identityLogin: 'identity.login',
  identityRegistered: 'identity.registered',
  identityBound: 'identity.bound',
  identityUnbound: 'identity.unbound'
} as const;

export type AuditAction = (typeof AuditActions)[keyof typeof AuditActions];

export interface AuditEventInput {
  action: AuditAction;
  result: AuditResult;
  userId?: string | null;
  sessionId?: string | null;
  reason?: string;
  target?: string;
  details?: Record<string, unknown>;
}

const IP_LENGTH = 64;
const USER_AGENT_LENGTH = 255;
const REASON_LENGTH = 255;
const TARGET_LENGTH = 100;

export function clientAddress(request: Request | undefined): string | null {
  return normalizeAddress(request?.ip)?.slice(0, IP_LENGTH) ?? null;
}

@Injectable()
export class SecurityAuditService {
  private readonly logger = new Logger(SecurityAuditService.name);

  constructor(@InjectRepository(IamAuditEvent) private readonly repository: Repository<IamAuditEvent>) {}

  async record(request: Request | undefined, event: AuditEventInput): Promise<void> {
    const agent = request?.headers?.['user-agent'];
    try {
      await this.repository.insert({
        userId: event.userId ?? null,
        sessionId: event.sessionId ?? null,
        action: event.action,
        result: event.result,
        reason: event.reason?.slice(0, REASON_LENGTH) ?? null,
        target: event.target?.slice(0, TARGET_LENGTH) ?? null,
        ip: clientAddress(request),
        userAgent: (Array.isArray(agent) ? agent[0] : agent)?.slice(0, USER_AGENT_LENGTH) ?? null,
        details: event.details ?? null
      });
    } catch (error) {
      this.logger.warn(`security audit event ${event.action} not stored: ${(error as Error).message}`);
    }
  }
}
