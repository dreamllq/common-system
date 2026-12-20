import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { loadAuthPolicy, type AuthPolicy } from '../auth-policy';
import { LOGIN_ERROR_CODES, LoginProtectionService } from './login-protection.service';

function createRedis() {
  const strings = new Map<string, { value: string; expiresAt: number | null }>();
  let now = Date.now();
  const alive = (entry: { expiresAt: number | null } | undefined) => !!entry && (entry.expiresAt === null || entry.expiresAt > now);
  const redis = {
    advance: (seconds: number) => (now += seconds * 1000),
    keys: () => [...strings.keys()].filter(key => alive(strings.get(key))),
    async incr(key: string) {
      const entry = strings.get(key);
      const value = alive(entry) ? Number(entry.value) + 1 : 1;
      strings.set(key, { value: String(value), expiresAt: alive(entry) ? entry.expiresAt : null });
      return value;
    },
    async expire(key: string, seconds: number) {
      strings.set(key, { ...strings.get(key)!, expiresAt: now + seconds * 1000 });
      return 1;
    },
    async ttl(key: string) {
      const entry = strings.get(key);
      return alive(entry) ? Math.ceil((entry.expiresAt! - now) / 1000) : -2;
    },
    async set(key: string, value: string, _unit?: string, seconds?: number) {
      strings.set(key, { value, expiresAt: seconds ? now + seconds * 1000 : null });
      return 'OK';
    },
    async del(key: string) {
      return strings.delete(key) ? 1 : 0;
    }
  };
  return redis;
}

describe('LoginProtectionService', () => {
  let policy: AuthPolicy;
  let redis: ReturnType<typeof createRedis>;
  let audit: { record: Mock };
  let service: LoginProtectionService;
  let request: { ip: string };

  beforeEach(() => {
    policy = loadAuthPolicy({ NODE_ENV: 'test' });
    redis = createRedis();
    audit = { record: vi.fn(async () => undefined) };
    request = { ip: '203.0.113.9' };
    service = new LoginProtectionService(policy, redis as any, audit as any);
  });

  describe('assertAllowed', () => {
    it('passes while nothing is locked', async () => {
      await expect(service.assertAllowed({ username: 'admin', ip: '203.0.113.9' }, request as any)).resolves.toBeUndefined();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('throws a 429 naming the waiting time once the account is locked', async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await service.recordFailure({ username: 'Admin', ip: '203.0.113.9' }, 'wrong password');
      }
      redis.advance(60);

      const error = await service.assertAllowed({ username: ' admin ', ip: '203.0.113.9' }, request as any).catch(e => e);

      expect(error).toBeInstanceOf(HttpException);
      expect(error.getStatus()).toBe(429);
      expect(error.getResponse()).toMatchObject({ code: LOGIN_ERROR_CODES.accountLocked, retryAfterSeconds: 840 });
      expect(error.getResponse().message).toBe('失败次数过多，账号已锁定，请 14 分钟后再试');
      expect(audit.record).toHaveBeenCalledWith(request, expect.objectContaining({ action: 'login.failure', result: 'denied', reason: 'account locked', target: ' admin ' }));
    });

    it('locks an address after its own threshold regardless of the account', async () => {
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await service.recordFailure({ username: `user-${attempt}`, ip: '198.51.100.7' }, 'wrong password');
      }

      const error = await service.assertAllowed({ username: 'somebody-else', ip: '198.51.100.7' }, request as any).catch(e => e);

      expect(error.getStatus()).toBe(429);
      expect(error.getResponse()).toMatchObject({ code: LOGIN_ERROR_CODES.addressLocked });
    });

    it('is disabled per scope through the policy', async () => {
      const relaxed = loadAuthPolicy({ LWS_AUTH_LOGIN_MAX_FAILURES: '0', LWS_AUTH_LOGIN_IP_MAX_FAILURES: '0' });
      const open = new LoginProtectionService(relaxed, redis as any, audit as any);

      await open.recordFailure({ username: 'admin', ip: '203.0.113.9' }, 'wrong password');
      await open.recordFailure({ username: 'admin', ip: '203.0.113.9' }, 'wrong password');

      await expect(open.assertAllowed({ username: 'admin', ip: '203.0.113.9' }, request as any)).resolves.toBeUndefined();
      expect(redis.keys()).toEqual([]);
    });
  });

  describe('recordFailure', () => {
    it('counts failures per normalized account and per address, each in its own window', async () => {
      const first = await service.recordFailure({ username: 'Admin', ip: '203.0.113.9' }, 'wrong password', request as any);
      const second = await service.recordFailure({ username: 'admin', ip: '203.0.113.10' }, 'wrong password', request as any);

      expect(first).toEqual({ failures: 1, locked: false, scope: null, lockSeconds: null });
      expect(second).toMatchObject({ failures: 2, locked: false });
      expect(audit.record).toHaveBeenLastCalledWith(request, {
        action: 'login.failure',
        result: 'failure',
        target: 'admin',
        reason: 'wrong password',
        details: { ip: '203.0.113.10', failures: 2, locked: false }
      });
    });

    it('locks the account on the fifth failure and forgets the counter', async () => {
      let outcome = { locked: false } as Awaited<ReturnType<typeof service.recordFailure>>;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        outcome = await service.recordFailure({ username: 'admin', ip: `203.0.113.${attempt}` }, 'wrong password');
      }

      expect(outcome).toEqual({ failures: 5, locked: true, scope: 'account', lockSeconds: 900 });
      expect(redis.keys().filter(key => key.includes('login-fail:account'))).toEqual([]);
      expect(redis.keys().filter(key => key.includes('login-lock:account'))).toHaveLength(1);
    });

    it('keeps counting the address independently while the account counter restarts', async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await service.recordFailure({ username: 'admin', ip: '203.0.113.9' }, 'wrong password');
      }
      await service.recordSuccess('admin');
      const outcome = await service.recordFailure({ username: 'admin', ip: '203.0.113.9' }, 'wrong password');

      expect(outcome).toMatchObject({ failures: 4, locked: false });
    });

    it('lets a failure counter lapse with the window', async () => {
      await service.recordFailure({ username: 'admin', ip: '203.0.113.9' }, 'wrong password');
      redis.advance(15 * 60 + 1);

      const outcome = await service.recordFailure({ username: 'admin', ip: '203.0.113.9' }, 'wrong password');

      expect(outcome).toMatchObject({ failures: 1 });
    });

    it('releases a lock when its time is over', async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await service.recordFailure({ username: 'admin', ip: `203.0.113.${attempt}` }, 'wrong password');
      }
      redis.advance(900);

      await expect(service.assertAllowed({ username: 'admin', ip: '203.0.113.9' }, request as any)).resolves.toBeUndefined();
    });
  });

  describe('recordSuccess', () => {
    it('clears the account counter only', async () => {
      await service.recordFailure({ username: 'admin', ip: '203.0.113.9' }, 'wrong password');

      await service.recordSuccess('admin');

      expect(redis.keys().some(key => key.includes('login-fail:account'))).toBe(false);
      expect(redis.keys().some(key => key.includes('login-fail:ip'))).toBe(true);
    });

    it('ignores an empty username', async () => {
      await service.recordFailure({ ip: '203.0.113.9' }, 'wrong sms code');

      await expect(service.recordSuccess(undefined)).resolves.toBeUndefined();
    });
  });
});
