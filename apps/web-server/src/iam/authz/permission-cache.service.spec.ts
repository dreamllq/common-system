import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAuthPolicy } from '../auth-policy';
import {
  SUPER_ADMIN,
  PermissionCacheService,
} from './permission-cache.service';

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

  it('loads the permissions once and serves them from redis afterwards', async () => {
    const loader = vi.fn(async () => ({
      super: false,
      permissions: ['users_read'],
    }));

    await expect(service.resolve('u1', loader)).resolves.toEqual({
      super: false,
      permissions: ['users_read'],
    });
    await expect(service.resolve('u1', loader)).resolves.toEqual({
      super: false,
      permissions: ['users_read'],
    });

    expect(loader).toHaveBeenCalledTimes(1);
    expect(redis.strings.get('iam:perms:0:u1')).toBe(
      JSON.stringify({ super: false, permissions: ['users_read'] }),
    );
  });

  it('keeps accounts apart', async () => {
    await service.resolve('u1', async () => ({
      super: false,
      permissions: [],
    }));
    await service.resolve('u2', async () => ({ super: true, permissions: [] }));

    await expect(
      service.resolve('u2', async () => ({ super: false, permissions: ['x'] })),
    ).resolves.toEqual({ super: true, permissions: [] });
    await expect(
      service.resolve('u1', async () => ({ super: true, permissions: [] })),
    ).resolves.toEqual({ super: false, permissions: [] });
  });

  it('drops one account on invalidateUser', async () => {
    await service.resolve('u1', async () => ({
      super: false,
      permissions: ['a'],
    }));
    await service.resolve('u2', async () => ({
      super: false,
      permissions: ['b'],
    }));

    await service.invalidateUser('u1');

    await expect(
      service.resolve('u1', async () => ({
        super: false,
        permissions: ['new'],
      })),
    ).resolves.toMatchObject({ permissions: ['new'] });
    await expect(
      service.resolve('u2', async () => ({ super: false, permissions: [] })),
    ).resolves.toMatchObject({ permissions: ['b'] });
  });

  it('drops every cached account on invalidateAll by bumping the version', async () => {
    await service.resolve('u1', async () => ({
      super: false,
      permissions: ['a'],
    }));
    await service.resolve('u2', async () => ({
      super: false,
      permissions: ['b'],
    }));

    await service.invalidateAll();

    await expect(
      service.resolve('u1', async () => ({
        super: false,
        permissions: ['after'],
      })),
    ).resolves.toMatchObject({ permissions: ['after'] });
    await expect(
      service.resolve('u2', async () => ({
        super: false,
        permissions: ['after'],
      })),
    ).resolves.toMatchObject({ permissions: ['after'] });
    expect(redis.strings.get('iam:perms:version')).toBe('1');
  });

  it('lets a super administrator through everything and checks exact keys otherwise', () => {
    const superAdmin: Parameters<typeof service.allows>[0] = {
      super: true,
      permissions: [],
    };
    const editor: Parameters<typeof service.allows>[0] = {
      super: false,
      permissions: ['users_read', SUPER_ADMIN],
    };

    expect(service.allows(superAdmin, 'anything')).toBe(true);
    expect(service.allows(editor, 'users_read')).toBe(true);
    expect(service.allows(editor, 'users_write')).toBe(false);
    expect(service.allows(editor, 'users_read_more')).toBe(false);
  });
});
