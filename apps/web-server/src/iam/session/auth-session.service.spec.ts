import { JwtService } from '@nestjs/jwt';
import { verifyPassword } from 'src/common/password-hash';

vi.mock('src/common/password-hash', () => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
  needsRehash: vi.fn(),
  isArgon2Hash: vi.fn(),
  sha256Hex: vi.fn()
}));
import { HttpException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { Response } from 'express';
import { loadAuthPolicy, type AuthPolicy } from '../auth-policy';
import { AUTH_ERROR_CODES, AUTH_ERROR_MESSAGES, AuthSessionService } from './auth-session.service';
import { SessionStore, type StoredSession } from './session.store';

const SECRET = 'unit-test-secret-0123456789abcdef0123456789';
const DAY = 24 * 60 * 60;
const START = Date.parse('2026-01-01T00:00:00Z');

type Entry = { value: string; expiresAt: number | null };
type SetEntry = { members: Set<string>; expiresAt: number | null };

function createRedis() {
  const strings = new Map<string, Entry>();
  const sets = new Map<string, SetEntry>();
  const alive = (entry: Entry | SetEntry | undefined): entry is Entry & SetEntry => !!entry && (entry.expiresAt === null || entry.expiresAt > Date.now());
  const calls: unknown[][] = [];
  const redis = {
    calls,
    strings,
    sets,
    async get(key: string) {
      const entry = strings.get(key);
      return alive(entry) ? entry.value : null;
    },
    async set(key: string, value: string, ...args: unknown[]) {
      calls.push(['set', key, value, ...args]);
      const [unit, amount, mode] = args as [string, number, string?];
      if (unit === 'PX' && mode === 'NX' && alive(strings.get(key))) {
        return null;
      }
      const expiresAt = unit === 'EX' ? Date.now() + amount * 1000 : unit === 'PX' ? Date.now() + amount : null;
      strings.set(key, { value, expiresAt });
      return 'OK';
    },
    async del(key: string) {
      calls.push(['del', key]);
      return strings.delete(key) ? 1 : 0;
    },
    async sadd(key: string, member: string) {
      const entry = sets.get(key) ?? { members: new Set(), expiresAt: null };
      entry.members.add(member);
      sets.set(key, entry);
      return 1;
    },
    async srem(key: string, member: string) {
      return sets.get(key)?.members.delete(member) ? 1 : 0;
    },
    async smembers(key: string) {
      const entry = sets.get(key);
      return alive(entry) ? [...entry.members] : [];
    },
    async expire(key: string, seconds: number) {
      const entry = sets.get(key);
      if (!entry) {
        return 0;
      }
      entry.expiresAt = Date.now() + seconds * 1000;
      return 1;
    }
  };
  return redis;
}

function createResponse() {
  const cookies = new Map<string, { value: string; options: Record<string, unknown> }>();
  const res = {
    cookies,
    cookie(name: string, value: string, options: Record<string, unknown>) {
      cookies.set(name, { value, options });
      return this;
    },
    clearCookie(name: string, options: Record<string, unknown>) {
      cookies.set(name, { value: '', options: { ...options, cleared: true } });
      return this;
    }
  };
  return res as unknown as Response & typeof res;
}

describe('AuthSessionService', () => {
  let policy: AuthPolicy;
  let redis: ReturnType<typeof createRedis>;
  let store: SessionStore;
  let repository: { insert: Mock; update: Mock };
  let dataSource: { getRepository: Mock };
  let audit: { record: Mock };
  let loginProtection: { recordFailure: Mock; recordSuccess: Mock };
  let systems: { resolveTarget: Mock };
  let service: AuthSessionService;
  let userRow: Record<string, unknown> | null;

  const request = (headers: Record<string, string> = {}, ip = '203.0.113.9') => ({ headers, ip }) as any;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    policy = loadAuthPolicy({ NODE_ENV: 'test' });
    redis = createRedis();
    store = new SessionStore(redis as any);
    repository = { insert: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({ affected: 1 }) };
    userRow = { id: 'u1', isActive: true, isSuper: false, kind: 'staff', mustChangePassword: false };
    dataSource = { getRepository: vi.fn(() => ({ findOne: vi.fn(async () => userRow) })) };
    audit = { record: vi.fn(async () => undefined) };
    loginProtection = { recordFailure: vi.fn(async () => ({ locked: false })), recordSuccess: vi.fn() };
    systems = { resolveTarget: vi.fn(async () => ({ code: 'console', isActive: true })) };
    service = new AuthSessionService(policy, redis as any, store, new JwtService({ secret: SECRET }), audit as any, repository as any, dataSource as any, loginProtection as any, systems as any);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const issueBearer = (userId = 'u1') => service.issue(userId, { req: request(), methods: ['password'] });
  const issueCookie = (userId = 'u1') => {
    const res = createResponse();
    return service
      .issue(userId, { req: request({ 'x-auth-mode': 'cookie', 'user-agent': 'ua/1.0' }), res, methods: ['sms'] })
      .then(tokens => ({ tokens, res }));
  };
  const advance = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

  describe('issue', () => {
    it('returns both tokens in bearer mode and records the session', async () => {
      const tokens = await issueBearer();

      expect(tokens.expires_in).toBe(12 * 60 * 60);
      expect(tokens.access_token.split('.')).toHaveLength(3);
      expect(tokens.refresh_token.split('.')).toHaveLength(2);
      expect(repository.insert).toHaveBeenCalledTimes(1);
      expect(repository.insert.mock.calls[0][0]).toMatchObject({
        userId: 'u1',
        mode: 'bearer',
        authMethods: 'password',
        ip: '203.0.113.9',
        revokedAt: null
      });
      expect(await store.list('u1')).toHaveLength(1);
      expect(audit.record).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ action: 'login.success', result: 'success', userId: 'u1', target: 'password', details: { mode: 'bearer', kind: 'staff', system: 'console' } })
      );
    });

    it('gives a staff account a 30 minute idle window in cookie mode and keeps the session that long in redis', async () => {
      await issueCookie();

      const sessionKey = [...redis.strings.keys()].find(key => key.startsWith('iam:session:'))!;
      const entry = redis.strings.get(sessionKey)!;
      expect(Math.round((entry.expiresAt - Date.now()) / 1000)).toBe(30 * 60 + 60);
      expect(repository.insert.mock.calls[0][0]).toMatchObject({
        lastRefreshedAt: new Date(START),
        idleExpiresAt: new Date(START + 30 * 60 * 1000),
        absoluteExpiresAt: new Date(START + 12 * 60 * 60 * 1000)
      });
    });

    it('never lets a bearer session idle out before its long lived access token does', async () => {
      await issueBearer();

      const sessionKey = [...redis.strings.keys()].find(key => key.startsWith('iam:session:'))!;
      expect(Math.round((redis.strings.get(sessionKey)!.expiresAt - Date.now()) / 1000)).toBe(12 * 60 * 60 + 60);
    });

    it('gives a customer a 30 day window', async () => {
      userRow = { id: 'u2', isActive: true, kind: 'customer', mustChangePassword: false };

      await issueCookie('u2');

      expect(repository.insert.mock.calls[0][0]).toMatchObject({
        idleExpiresAt: new Date(START + 30 * DAY * 1000),
        absoluteExpiresAt: new Date(START + 30 * DAY * 1000)
      });
    });

    it('issues a 15 minute access token through httpOnly cookies when the client asks for cookie mode', async () => {
      const { tokens, res } = await issueCookie();

      expect(tokens).toEqual({ expires_in: 15 * 60 });
      expect(res.cookies.get('lws_access_token')).toMatchObject({ options: { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 15 * 60 * 1000 } });
      expect(res.cookies.get('lws_refresh_token')!.options).toMatchObject({ httpOnly: true, sameSite: 'strict', path: '/api/auth' });
      expect(res.cookies.get('lws_csrf')!.options).toMatchObject({ httpOnly: false, sameSite: 'strict', path: '/' });
      expect(res.cookies.get('lws_csrf')!.value).toMatch(/^[0-9a-f]{32}$/);
      expect(repository.insert.mock.calls[0][0]).toMatchObject({ mode: 'cookie', authMethods: 'sms', userAgent: 'ua/1.0' });
    });

    it('does not mark cookies as secure outside production unless told to', async () => {
      policy = loadAuthPolicy({ NODE_ENV: 'development' });
      service = new AuthSessionService(policy, redis as any, store, new JwtService({ secret: SECRET }), audit as any, repository as any, dataSource as any, loginProtection as any, systems as any);

      const { res } = await issueCookie();

      expect(res.cookies.get('lws_access_token')!.options.secure).toBe(false);
    });

    it('no longer infers the account type from a username or roles', async () => {
      userRow = { id: 'u1', isActive: true, kind: 'customer', mustChangePassword: false, username: 'bob', roles: [{ id: 'r1' }] };

      const tokens = await issueBearer();

      expect(audit.record).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ action: 'login.success', details: { mode: 'bearer', kind: 'customer', system: 'console' } })
      );
      expect(tokens.expires_in).toBe(12 * 60 * 60);
    });

    it('carries a pending password change into the session so that requests can be held back', async () => {
      userRow = { id: 'u1', isActive: true, kind: 'staff', mustChangePassword: true };

      const { access_token } = await issueBearer();

      expect(repository.insert.mock.calls[0][0]).toMatchObject({ mustChangePassword: true });
      await expect(service.verifyAccessToken(access_token)).resolves.toMatchObject({ id: 'u1', mustChangePassword: true });
    });

    it('counts a password login as a fresh verification and other logins as none', async () => {
      await issueBearer();
      const passwordSession = await store.get((await store.list('u1'))[0]);

      await issueCookie('u2');
      const smsSession = await store.get((await store.list('u2'))[0]);

      expect(passwordSession?.authenticatedAt).toBe(START);
      expect(smsSession?.authenticatedAt).toBe(0);
      expect(repository.insert.mock.calls[0][0]).toMatchObject({ authenticatedAt: new Date(START) });
      expect(repository.insert.mock.calls[1][0]).toMatchObject({ authenticatedAt: null });
    });

    it('binds the session to the system it was opened for', async () => {
      systems.resolveTarget.mockResolvedValueOnce({ code: 'client', isActive: true });

      const { access_token } = await issueBearer();

      expect(systems.resolveTarget).toHaveBeenCalledWith('u1', undefined, ['console', 'client']);
      await expect(service.verifyAccessToken(access_token)).resolves.toMatchObject({ system: 'client' });
      expect(repository.insert.mock.calls[0][0]).toMatchObject({ systemCode: 'client' });
      expect(audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ details: { mode: 'bearer', kind: 'staff', system: 'client' } }));

      await issueCookie('u2');
      expect(systems.resolveTarget).toHaveBeenLastCalledWith('u2', undefined, ['client', 'console']);
    });

    it('passes an explicitly requested system on and opens nothing when the account may not enter it', async () => {
      systems.resolveTarget.mockRejectedValueOnce(Object.assign(new Error('denied'), { status: 403 }));

      await expect(service.issue('u1', { req: request(), methods: ['password'], system: 'crm' })).rejects.toThrow('denied');

      expect(systems.resolveTarget).toHaveBeenCalledWith('u1', 'crm', ['console', 'client']);
      expect(repository.insert).not.toHaveBeenCalled();
      expect(await store.list('u1')).toEqual([]);
    });

    it('refuses to open a session for a disabled account', async () => {
      userRow = { ...userRow, isActive: false };

      const error = await issueBearer().catch(e => e);

      expect(error.getStatus()).toBe(401);
      expect(error.getResponse()).toEqual({ message: '账号已停用', code: 11012 });
      expect(repository.insert).not.toHaveBeenCalled();
      expect(await store.list('u1')).toEqual([]);
    });

    it('drops the stored session again when the session row cannot be written', async () => {
      repository.insert.mockRejectedValueOnce(new Error('db down'));

      await expect(issueBearer()).rejects.toThrow('db down');
      expect(await store.list('u1')).toEqual([]);
      expect(await redis.smembers('iam:user-sessions:u1')).toEqual([]);
    });
  });

  describe('reauthenticate', () => {
    const setup = (overrides: Record<string, unknown> = {}) => {
      dataSource = {
        getRepository: vi.fn(() => ({
          findOne: vi.fn(async () => ({ id: 'u1', username: 'bob', password: { password: 'hashed(old)' }, ...overrides }))
        }))
      };
      service = new AuthSessionService(policy, redis as any, store, new JwtService({ secret: SECRET }), audit as any, repository as any, dataSource as any, loginProtection as any, systems as any);
    };

    it('marks the current session as freshly verified', async () => {
      (verifyPassword as Mock).mockResolvedValue(true);
      const { access_token } = await issueBearer();
      setup();
      const user = await service.verifyAccessToken(access_token);
      vi.setSystemTime(START + 20 * 60 * 1000);

      await service.reauthenticate(user, 'old', { req: request() });

      expect(await service.verifyAccessToken(access_token)).toMatchObject({ authenticatedAt: START + 20 * 60 * 1000 });
      expect(repository.update).toHaveBeenCalledWith({ id: user.sessionId }, { authenticatedAt: new Date(START + 20 * 60 * 1000) });
      expect(loginProtection.recordFailure).not.toHaveBeenCalled();
      expect(loginProtection.recordSuccess).toHaveBeenCalledWith('bob');
      expect(audit.record).toHaveBeenCalledWith(expect.anything(), { action: 'reauth.success', result: 'success', userId: 'u1', sessionId: user.sessionId });
    });

    it('counts a wrong password towards the login lock and says nothing more than that', async () => {
      (verifyPassword as Mock).mockResolvedValue(false);
      const { access_token } = await issueBearer();
      setup();
      const user = await service.verifyAccessToken(access_token);

      const error = await service.reauthenticate(user, 'wrong', { req: request() }).catch(e => e);

      expect(error.getStatus()).toBe(400);
      expect(error.getResponse()).toEqual({ message: '密码错误', code: 11026 });
      expect(loginProtection.recordFailure).toHaveBeenCalledTimes(1);
      expect(audit.record).toHaveBeenCalledWith(expect.anything(), { action: 'reauth.failure', result: 'failure', userId: 'u1', sessionId: user.sessionId, reason: 'wrong password' });
      expect(await service.verifyAccessToken(access_token)).toMatchObject({ authenticatedAt: START });
    });

    it('tells an account without a password to set one first', async () => {
      const { access_token } = await issueBearer();
      setup({ password: null });

      const error = await service.reauthenticate(await service.verifyAccessToken(access_token), 'x').catch(e => e);

      expect(error.getStatus()).toBe(400);
      expect(error.getResponse()).toEqual({ message: '当前账号未设置密码，无法验证身份' });
      expect(verifyPassword).not.toHaveBeenCalled();
    });

    it('refuses to verify a session that was logged out in the meantime', async () => {
      (verifyPassword as Mock).mockResolvedValue(true);
      const { access_token, refresh_token } = await issueBearer();
      setup();
      const user = await service.verifyAccessToken(access_token);
      await service.logout(user);

      await expect(service.reauthenticate({ ...user, sessionId: user.sessionId }, 'old')).rejects.toMatchObject({ status: 401 });
      expect(repository.update).not.toHaveBeenCalledWith({ id: user.sessionId }, expect.anything());
      void refresh_token;
    });
  });

  describe('passwordChanged', () => {
    it('lifts the hold for the current session and logs every other session of the account out', async () => {
      userRow = { id: 'u1', isActive: true, kind: 'staff', mustChangePassword: true };
      const current = await issueBearer();
      const other = await issueBearer();
      const currentId = (await service.verifyAccessToken(current.access_token)).sessionId;

      await service.passwordChanged('u1', currentId);

      await expect(service.verifyAccessToken(current.access_token)).resolves.toMatchObject({ mustChangePassword: false });
      await expect(service.verifyAccessToken(other.access_token)).rejects.toMatchObject({ status: 401 });
      expect(repository.update).toHaveBeenCalledWith({ id: currentId }, { mustChangePassword: false });
      expect(repository.update).toHaveBeenCalledWith(
        { userId: 'u1', revokedAt: expect.anything(), id: expect.anything() },
        { revokedAt: new Date(START), revokeReason: 'password_changed' }
      );
    });

    it('treats a session stored before the flag existed as not pending', async () => {
      const { access_token } = await issueBearer();
      const { sessionId } = await service.verifyAccessToken(access_token);
      const stored = (await store.get(sessionId))!;
      delete stored.mustChangePassword;
      await store.save(stored);

      await expect(service.verifyAccessToken(access_token)).resolves.toMatchObject({ mustChangePassword: false });
    });
  });

  describe('verifyAccessToken', () => {
    it('returns the request user for a token whose session is alive', async () => {
      const { access_token } = await issueBearer();

      await expect(service.verifyAccessToken(access_token)).resolves.toEqual({
        id: 'u1',
        sessionId: expect.any(String),
        authMode: 'bearer',
        mustChangePassword: false,
        authenticatedAt: START,
        system: 'console',
      });
    });

    it('rejects a missing, malformed or tampered token with the token invalid code', async () => {
      const { access_token } = await issueBearer();
      const attempts = [undefined, '', 'not-a-jwt', `${access_token!.slice(0, -2)}xx`];

      for (const token of attempts) {
        const error = await service.verifyAccessToken(token).catch(e => e);
        expect(error.getStatus()).toBe(401);
        expect(error.getResponse()).toEqual({ message: AUTH_ERROR_MESSAGES[AUTH_ERROR_CODES.tokenInvalid], code: 11010 });
      }
    });

    it('rejects a token whose session was revoked', async () => {
      const { access_token } = await issueBearer();
      const { sessionId } = await service.verifyAccessToken(access_token);

      await service.revoke(sessionId, 'u1', 'logout');

      await expect(service.verifyAccessToken(access_token)).rejects.toMatchObject({ status: 401 });
    });

    it('names the account state once the next request notices that the admin disabled the account', async () => {
      const { access_token } = await issueBearer();
      userRow = { ...userRow, isActive: false };
      await service.invalidateAccountStatus('u1');

      await expect(service.verifyAccessToken(access_token)).resolves.toMatchObject({ id: 'u1' });
      await expect(service.assertAccountActive('u1')).resolves.toBe(false);

      const error = await service.verifyAccessToken(access_token).catch(e => e);

      expect(error.getResponse()).toEqual({ message: '账号已停用', code: 11012 });
    });

    it('does not refresh a revoked session even when its refresh token is still presented', async () => {
      const { access_token, refresh_token } = await issueBearer();
      await service.revoke((await service.verifyAccessToken(access_token)).sessionId, 'u1', 'logout');

      const error = await service.refresh({ req: request(), refreshToken: refresh_token }).catch(e => e);

      expect(error.getResponse()).toMatchObject({ code: 11011 });
      expect(repository.update).toHaveBeenCalledTimes(1);
    });

    it('rejects a token once the session reached its absolute lifetime and marks it expired', async () => {
      const { access_token } = await issueBearer();
      const { sessionId } = await service.verifyAccessToken(access_token);
      const key = `iam:session:${sessionId}`;
      redis.strings.set(key, { value: JSON.stringify({ ...JSON.parse(redis.strings.get(key)!.value), absoluteExpiresAt: Date.now() - 1 }), expiresAt: null });

      await expect(service.verifyAccessToken(access_token)).rejects.toMatchObject({ status: 401 });
      expect(repository.update).toHaveBeenCalledWith({ id: sessionId, revokedAt: expect.anything() }, { revokedAt: new Date(), revokeReason: 'expired' });
      expect(await redis.smembers('iam:user-sessions:u1')).toEqual([]);
    });

    it('keeps accepting a cookie token for a full 15 minutes only', async () => {
      const { tokens, res } = await issueCookie();
      const access_token = res.cookies.get('lws_access_token')!.value;
      advance(14 * 60);

      await expect(service.verifyAccessToken(access_token)).resolves.toMatchObject({ id: 'u1', authMode: 'cookie' });
      expect(tokens.expires_in).toBe(15 * 60);
      advance(2 * 60);

      await expect(service.verifyAccessToken(access_token)).rejects.toMatchObject({ status: 401 });
    });
  });

  describe('refresh', () => {
    it('rotates the refresh token and issues a new access token', async () => {
      const { access_token, refresh_token } = await issueBearer();
      advance(30 * 60);

      const renewed = await service.refresh({ req: request(), refreshToken: refresh_token });

      expect(renewed.refresh_token).not.toBe(refresh_token);
      expect(renewed.access_token).not.toBe(access_token);
      expect(await service.verifyAccessToken(access_token)).toMatchObject({ id: 'u1' });
      expect(await service.verifyAccessToken(renewed.access_token)).toMatchObject({ id: 'u1' });
      expect(repository.update).toHaveBeenCalledWith(
        renewed.refresh_token!.split('.')[0],
        expect.objectContaining({ lastRefreshedAt: new Date(), idleExpiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000) })
      );
      expect(audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'token.refresh', result: 'success' }));
    });

    it('accepts the previous refresh token once more inside the grace window', async () => {
      const { refresh_token } = await issueBearer();

      const first = await service.refresh({ req: request(), refreshToken: refresh_token });
      advance(5);
      const second = await service.refresh({ req: request(), refreshToken: refresh_token });

      expect(second.refresh_token).not.toBe(first.refresh_token);
      await expect(service.verifyAccessToken(second.access_token)).resolves.toMatchObject({ id: 'u1' });
    });

    it('revokes the session when a refresh token is replayed after the grace window', async () => {
      const { access_token, refresh_token } = await issueBearer();
      const renewed = await service.refresh({ req: request(), refreshToken: refresh_token });
      advance(policy.refreshGraceSeconds + 1);

      const error = await service.refresh({ req: request(), refreshToken: refresh_token }).catch(e => e);

      expect(error.getStatus()).toBe(401);
      expect(error.getResponse()).toEqual({ message: '刷新令牌已被使用，会话已吊销', code: 11011 });
      await expect(service.verifyAccessToken(renewed.access_token)).rejects.toMatchObject({ status: 401 });
      await expect(service.verifyAccessToken(access_token)).rejects.toMatchObject({ status: 401 });
      expect(repository.update).toHaveBeenLastCalledWith(expect.anything(), { revokedAt: new Date(), revokeReason: 'refresh_token_reused' });
      expect(audit.record).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ action: 'token.refresh_reused', result: 'denied', userId: 'u1' })
      );
    });

    it('rejects an unknown refresh token without touching any session', async () => {
      const error = await service.refresh({ req: request(), refreshToken: 'unknown-session.secret' }).catch(e => e);

      expect(error.getResponse()).toEqual({ message: '会话已失效', code: 11011 });
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects a request without any refresh token', async () => {
      const error = await service.refresh({ req: request() }).catch(e => e);

      expect(error.getResponse()).toEqual({ message: '缺少刷新令牌', code: 11011 });
    });

    it('rejects a session that outlived its absolute lifetime', async () => {
      const { refresh_token } = await issueBearer();
      advance(12 * 60 * 60 + 1);
      redis.strings.forEach(entry => (entry.expiresAt = null));

      const error = await service.refresh({ req: request(), refreshToken: refresh_token }).catch(e => e);

      expect(error.getResponse()).toMatchObject({ code: 11011 });
      expect(await store.list('u1')).toEqual([]);
    });

    it('reads the refresh token from the cookie in cookie mode and sets fresh cookies', async () => {
      const { res } = await issueCookie();
      const cookieToken = res.cookies.get('lws_refresh_token')!.value;
      const csrfBeforeRefresh = res.cookies.get('lws_csrf')!.value;

      const renewed = await service.refresh({ req: request({ cookie: `lws_refresh_token=${encodeURIComponent(cookieToken)}` }), res });

      expect(renewed).toEqual({ expires_in: 15 * 60 });
      expect(res.cookies.get('lws_refresh_token')!.value).not.toBe(cookieToken);
      expect(res.cookies.get('lws_access_token')!.value.split('.')).toHaveLength(3);
      expect(res.cookies.get('lws_csrf')!.value).not.toBe(csrfBeforeRefresh);
    });

    it('refuses to refresh for a disabled account and revokes its sessions', async () => {
      const { refresh_token } = await issueBearer();
      userRow = { ...userRow, isActive: false };
      await service.invalidateAccountStatus('u1');

      const error = await service.refresh({ req: request(), refreshToken: refresh_token }).catch(e => e);

      expect(error.getResponse()).toEqual({ message: '账号已停用', code: 11012 });
      expect(await store.list('u1')).toEqual([]);
    });

    it('waits for a concurrent refresh of the same session instead of failing', async () => {
      const { refresh_token } = await issueBearer();
      const originalSet = redis.set.bind(redis);
      const setSpy = vi.spyOn(redis, 'set');
      let lockCalls = 0;
      setSpy.mockImplementation(async (key: string, value: string, ...args: unknown[]) => {
        if (key.startsWith('iam:session-lock:')) {
          lockCalls += 1;
          return lockCalls <= 2 ? null : 'OK';
        }
        return originalSet(key, value, ...(args as []));
      });

      await expect(service.refresh({ req: request(), refreshToken: refresh_token })).resolves.toMatchObject({ expires_in: 12 * 60 * 60 });
      expect(lockCalls).toBe(3);
    });
  });

  describe('logout', () => {
    it('revokes only the current session and records it', async () => {
      const first = await issueBearer();
      const second = await issueBearer();
      const user = await service.verifyAccessToken(first.access_token);

      await service.logout(user, { req: request() });

      await expect(service.verifyAccessToken(first.access_token)).rejects.toMatchObject({ status: 401 });
      await expect(service.verifyAccessToken(second.access_token)).resolves.toMatchObject({ id: 'u1' });
      expect(repository.update).toHaveBeenCalledWith({ id: user.sessionId, revokedAt: expect.anything() }, { revokedAt: new Date(), revokeReason: 'logout' });
      expect(audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'logout', sessionId: user.sessionId }));
    });

    it('clears the auth cookies of a browser session', async () => {
      const { res } = await issueCookie();
      const user = await service.verifyAccessToken(res.cookies.get('lws_access_token')!.value);

      await service.logout(user, { req: request(), res });

      expect([...res.cookies.keys()]).toEqual(['lws_access_token', 'lws_refresh_token', 'lws_csrf']);
      expect(res.cookies.get('lws_refresh_token')!.options).toMatchObject({ cleared: true, path: '/api/auth' });
    });
  });

  describe('revokeAll', () => {
    it('revokes every live session of the account', async () => {
      const a = await issueBearer();
      const b = await issueBearer();
      await service.revoke((await service.verifyAccessToken(a.access_token)).sessionId, 'u1', 'logout');

      await expect(service.revokeAll('u1', 'disabled')).resolves.toBe(1);

      await expect(service.verifyAccessToken(a.access_token)).rejects.toMatchObject({ status: 401 });
      await expect(service.verifyAccessToken(b.access_token)).rejects.toMatchObject({ status: 401 });
      expect(await redis.smembers('iam:user-sessions:u1')).toEqual([]);
      expect(repository.update).toHaveBeenLastCalledWith({ userId: 'u1', revokedAt: expect.anything() }, { revokedAt: new Date(), revokeReason: 'disabled' });
      expect(audit.record).toHaveBeenCalledWith(undefined, expect.objectContaining({ action: 'session.revoked', result: 'denied', reason: 'disabled', details: { count: 1 } }));
    });
  });

  describe('assertAccountActive', () => {
    it('loads the account once and caches the answer', async () => {
      await expect(service.assertAccountActive('u1')).resolves.toBe(true);
      await expect(service.assertAccountActive('u1')).resolves.toBe(true);

      expect(dataSource.getRepository).toHaveBeenCalledTimes(1);
      expect(redis.strings.get('iam:user-active:u1')!.value).toBe('1');
    });

    it('revokes every session and reports the account when it is disabled', async () => {
      await issueBearer();
      userRow = { ...userRow, isActive: false };
      await service.invalidateAccountStatus('u1');

      await expect(service.assertAccountActive('u1', request())).resolves.toBe(false);
      await expect(service.assertAccountActive('u1')).resolves.toBe(false);

      expect(await store.list('u1')).toEqual([]);
      expect(audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'account.disabled', result: 'denied', userId: 'u1' }));
    });

    it('treats an unknown account as inactive', async () => {
      userRow = null;

      await expect(service.assertAccountActive('ghost')).resolves.toBe(false);
    });

    it('picks up a change after the cache is invalidated', async () => {
      await service.assertAccountActive('u1');
      userRow = { ...userRow, isActive: false };
      await service.invalidateAccountStatus('u1');

      await expect(service.assertAccountActive('u1')).resolves.toBe(false);
    });
  });

  it('exposes the same error shape for every auth failure', () => {
    const error = service.authError(AUTH_ERROR_CODES.accountDisabled) as HttpException;

    expect(error.getStatus()).toBe(401);
    expect(error.getResponse()).toEqual({ message: '账号已停用', code: 11012 });
  });

  it('keeps the stored session shape in sync with what the store saves', async () => {
    await issueBearer();
    const sid = (await store.list('u1'))[0];
    const stored = (await store.get(sid)) as StoredSession;

    expect(Object.keys(stored).sort()).toEqual(
      ['absoluteExpiresAt', 'authenticatedAt', 'idleExpiresAt', 'idleSeconds', 'mode', 'mustChangePassword', 'previousRefreshTokenHash', 'previousValidUntil', 'refreshTokenHash', 'sid', 'system', 'userId'].sort()
    );
    expect(stored.sid).toBe(sid);
  });
});
