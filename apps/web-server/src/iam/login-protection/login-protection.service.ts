import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import Redis from 'ioredis';
import { createHash } from 'crypto';
import { REDIS_CLIENT } from 'src/redis/redis.module';
import { AUTH_POLICY, type AuthPolicy } from '../auth-policy';
import { AuditActions, SecurityAuditService, clientAddress } from '../audit/security-audit.service';

export const LOGIN_ERROR_CODES = {
  accountLocked: 11014,
  addressLocked: 11015
} as const;

type Scope = 'account' | 'ip';

export interface LoginAttempt {
  username?: string | null;
  ip?: string | null;
}

export interface FailureOutcome {
  failures: number;
  locked: boolean;
  scope: Scope | null;
  lockSeconds: number | null;
}

const hashOf = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 32);
const normalizeUsername = (username: string) => username.trim().toLowerCase();

@Injectable()
export class LoginProtectionService {
  constructor(
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly audit: SecurityAuditService
  ) {}

  async assertAllowed(attempt: LoginAttempt, request?: Request): Promise<void> {
    for (const scope of this.scopes(attempt)) {
      const seconds = await this.redis.ttl(this.lockKey(scope, this.identity(scope, attempt)));
      if (seconds > 0) {
        await this.recordLockRefusal(scope, attempt, request, seconds);
        throw this.lockedError(scope, seconds);
      }
    }
  }

  async recordFailure(attempt: LoginAttempt, reason: string, request?: Request): Promise<FailureOutcome> {
    const outcome: FailureOutcome = { failures: 0, locked: false, scope: null, lockSeconds: null };
    for (const scope of this.scopes(attempt)) {
      const counterKey = this.failureKey(scope, this.identity(scope, attempt));
      const failures = await this.redis.incr(counterKey);
      if (failures === 1) {
        await this.redis.expire(counterKey, this.policy.loginProtection.windowSeconds);
      }
      outcome.failures = Math.max(outcome.failures, failures);
      if (failures >= this.policy.loginProtection[`${scope}MaxFailures`]) {
        await this.lock(scope, this.identity(scope, attempt));
        outcome.locked = true;
        outcome.scope = scope;
        outcome.lockSeconds = this.policy.loginProtection[`${scope}LockSeconds`];
      }
    }
    await this.audit.record(request, {
      action: AuditActions.loginFailure,
      result: 'failure',
      target: attempt.username ?? undefined,
      reason,
      details: { ip: attempt.ip ?? null, failures: outcome.failures, locked: outcome.locked }
    });
    return outcome;
  }

  async recordSuccess(username: string | null | undefined): Promise<void> {
    if (username) {
      await this.redis.del(this.failureKey('account', this.identity('account', { username })));
    }
  }

  lockedError(scope: Scope, seconds: number): HttpException {
    const wait = Math.max(1, Math.ceil(seconds / 60));
    return scope === 'account'
      ? new HttpException({ message: `失败次数过多，账号已锁定，请 ${wait} 分钟后再试`, code: LOGIN_ERROR_CODES.accountLocked, retryAfterSeconds: seconds }, HttpStatus.TOO_MANY_REQUESTS)
      : new HttpException(
          { message: '该网络地址登录失败次数过多，请稍后再试', code: LOGIN_ERROR_CODES.addressLocked, retryAfterSeconds: seconds },
          HttpStatus.TOO_MANY_REQUESTS
        );
  }

  private scopes(attempt: LoginAttempt): Scope[] {
    const scopes: Scope[] = [];
    if (attempt.username && this.policy.loginProtection.accountMaxFailures > 0 && this.policy.loginProtection.accountLockSeconds > 0) {
      scopes.push('account');
    }
    if (attempt.ip && this.policy.loginProtection.ipMaxFailures > 0 && this.policy.loginProtection.ipLockSeconds > 0) {
      scopes.push('ip');
    }
    return scopes;
  }

  private identity(scope: Scope, attempt: LoginAttempt): string {
    return scope === 'account' ? hashOf(normalizeUsername(attempt.username as string)) : hashOf(attempt.ip as string);
  }

  private failureKey(scope: Scope, identity: string): string {
    return `iam:login-fail:${scope}:${identity}`;
  }

  private lockKey(scope: Scope, identity: string): string {
    return `iam:login-lock:${scope}:${identity}`;
  }

  private async lock(scope: Scope, identity: string): Promise<void> {
    await this.redis.set(this.lockKey(scope, identity), '1', 'EX', this.policy.loginProtection[`${scope}LockSeconds`]);
    await this.redis.del(this.failureKey(scope, identity));
  }

  private async recordLockRefusal(scope: Scope, attempt: LoginAttempt, request: Request | undefined, seconds: number): Promise<void> {
    await this.audit.record(request, {
      action: AuditActions.loginFailure,
      result: 'denied',
      target: attempt.username ?? undefined,
      reason: scope === 'account' ? 'account locked' : 'address locked',
      details: { ip: attempt.ip ?? null, retryAfterSeconds: seconds }
    });
  }
}

export const loginAttemptFrom = (request: Request | undefined, username?: string | null): LoginAttempt => ({
  username: username ?? null,
  ip: clientAddress(request)
});
