import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAuthPolicy } from '../auth-policy';
import { PermissionCacheService } from './permission-cache.service';
import type { ResolvedPermissions } from './abac/decide';

function createRedis() {
  const strings = new Map<string, string>();
  return {
    strings,
    async get(key: string) {
      return strings.get(key) ?? null;
    },
    async set(key: string, value: string) {
      strings.set(key, value);
      return 'OK';
    },
    async del(key: string) {
      return strings.delete(key) ? 1 : 0;
    },
    async incr(key: string) {
      const next = String(Number(strings.get(key) ?? '0') + 1);
      strings.set(key, next);
      return Number(next);
    },
  };
}

const grants = (keys: string[]): ResolvedPermissions => ({
  super: false,
  roles: [
    {
      id: 'r1',
      name: 'reader',
      permissions: keys,
      conditions: null,
      scope: { dept: 'all' },
      rules: {},
    },
  ],
});

describe('PermissionCacheService', () => {
  let redis: ReturnType<typeof createRedis>;
  let service: PermissionCacheService;

  beforeEach(() => {
    redis = createRedis();
    service = new PermissionCacheService(
      loadAuthPolicy({ NODE_ENV: 'test' }),
      redis as any,
    );
  });

  it('loads the grants once and serves them from redis afterwards', async () => {
    const loader = vi.fn(async () => grants(['users_read']));

    await expect(service.resolve('u1', loader)).resolves.toEqual(
      grants(['users_read']),
    );
    await expect(service.resolve('u1', loader)).resolves.toEqual(
      grants(['users_read']),
    );

    expect(loader).toHaveBeenCalledTimes(1);
    expect(redis.strings.get('iam:perms:0:u1')).toBe(
      JSON.stringify(grants(['users_read'])),
    );
  });

  it('keeps accounts apart', async () => {
    await service.resolve('u1', async () => grants(['a']));
    await service.resolve('u2', async () => ({ super: true, roles: [] }));

    await expect(
      service.resolve('u2', async () => grants(['x'])),
    ).resolves.toEqual({ super: true, roles: [] });
    await expect(
      service.resolve('u1', async () => ({ super: true, roles: [] })),
    ).resolves.toEqual(grants(['a']));
  });

  it('drops one account on invalidateUser', async () => {
    await service.resolve('u1', async () => grants(['a']));
    await service.resolve('u2', async () => grants(['b']));

    await service.invalidateUser('u1');

    await expect(
      service.resolve('u1', async () => grants(['new'])),
    ).resolves.toEqual(grants(['new']));
    await expect(
      service.resolve('u2', async () => grants([])),
    ).resolves.toEqual(grants(['b']));
  });

  it('drops every cached account on invalidateAll by bumping the version', async () => {
    await service.resolve('u1', async () => grants(['a']));
    await service.resolve('u2', async () => grants(['b']));

    await service.invalidateAll();

    await expect(
      service.resolve('u1', async () => grants(['after'])),
    ).resolves.toEqual(grants(['after']));
    await expect(
      service.resolve('u2', async () => grants(['after'])),
    ).resolves.toEqual(grants(['after']));
    expect(redis.strings.get('iam:perms:version')).toBe('1');
  });
});
