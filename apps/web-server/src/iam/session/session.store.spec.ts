import { describe, expect, it } from 'vitest';
import { SessionStore, type StoredSession } from './session.store';

function createRedis() {
  const strings = new Map<string, { value: string; expiresAt: number | null }>();
  const sets = new Map<string, Set<string>>();
  const expiries: [string, number][] = [];
  let locked: string | null = null;
  const redis = {
    strings,
    sets,
    expiries,
    async get(key: string) {
      return strings.get(key)?.value ?? null;
    },
    async set(key: string, value: string, unit?: string, amount?: number, mode?: string) {
      if (mode === 'NX' && locked === key) {
        return null;
      }
      if (mode === 'NX') {
        locked = key;
      }
      strings.set(key, { value, expiresAt: unit ? Date.now() + amount! * (unit === 'EX' ? 1000 : 1) : null });
      return 'OK';
    },
    async del(key: string) {
      if (locked === key) {
        locked = null;
      }
      strings.delete(key);
      return 1;
    },
    async sadd(key: string, member: string) {
      if (!sets.has(key)) {
        sets.set(key, new Set());
      }
      sets.get(key)!.add(member);
      return 1;
    },
    async srem(key: string, member: string) {
      return sets.get(key)?.delete(member) ? 1 : 0;
    },
    async smembers(key: string) {
      return [...(sets.get(key) ?? [])];
    },
    async expire(key: string, seconds: number) {
      expiries.push([key, seconds]);
      return 1;
    }
  };
  return redis;
}

const session = (overrides: Partial<StoredSession> = {}): StoredSession => ({
  sid: 's1',
  userId: 'u1',
  mode: 'bearer',
  idleSeconds: 1800,
  refreshTokenHash: 'hash-1',
  previousRefreshTokenHash: null,
  previousValidUntil: 0,
  idleExpiresAt: Date.now() + 1800 * 1000,
  absoluteExpiresAt: Date.now() + 43200 * 1000,
  ...overrides
});

describe('SessionStore', () => {
  it('saves a session with a ttl that covers the idle window and indexes it under the user', async () => {
    const redis = createRedis();
    const store = new SessionStore(redis as any);
    const before = Date.now();

    await store.save(session());

    const entry = redis.strings.get('iam:session:s1')!;
    expect(JSON.parse(entry.value)).toMatchObject({ sid: 's1', userId: 'u1' });
    expect(entry.expiresAt! - before).toBeGreaterThan(1800 * 1000);
    expect(entry.expiresAt! - before).toBeLessThanOrEqual((1800 + 61) * 1000);
    expect(await store.list('u1')).toEqual(['s1']);
    expect(redis.expiries).toContainEqual(['iam:user-sessions:u1', 31 * 24 * 60 * 60]);
  });

  it('reads a session back as an object and answers null when it is gone', async () => {
    const redis = createRedis();
    const store = new SessionStore(redis as any);

    expect(await store.get('missing')).toBeNull();
    await store.save(session());
    await expect(store.get('s1')).resolves.toMatchObject({ sid: 's1', refreshTokenHash: 'hash-1' });
  });

  it('deletes a session and drops it from the user index', async () => {
    const redis = createRedis();
    const store = new SessionStore(redis as any);
    await store.save(session());
    await store.save(session({ sid: 's2' }));

    await store.delete('s1', 'u1');

    expect(await store.get('s1')).toBeNull();
    expect(await store.list('u1')).toEqual(['s2']);
  });

  it('keeps a revoked session for a while with its reason and drops it from the user index', async () => {
    const redis = createRedis();
    const store = new SessionStore(redis as any);
    await store.save(session());

    await expect(store.markRevoked('s1', 'u1', 'disabled')).resolves.toBe(true);
    await expect(store.markRevoked('s1', 'u1', 'logout')).resolves.toBe(false);

    await expect(store.get('s1')).resolves.toMatchObject({ revoked: true, revokeReason: 'disabled' });
    expect(await store.list('u1')).toEqual([]);
  });

  it('answers false when the session to revoke is already gone', async () => {
    const redis = createRedis();
    const store = new SessionStore(redis as any);

    await expect(store.markRevoked('missing', 'u1', 'logout')).resolves.toBe(false);
    expect(await store.get('missing')).toBeNull();
  });

  it('hands the rotation lock to exactly one caller and releases it again', async () => {
    const redis = createRedis();
    const store = new SessionStore(redis as any);

    expect(await store.acquireLock('s1')).toBe(true);
    expect(await store.acquireLock('s1')).toBe(false);
    expect(await store.acquireLock('s2')).toBe(true);

    await store.releaseLock('s1');

    expect(await store.acquireLock('s1')).toBe(true);
  });
});
