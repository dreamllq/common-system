import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from 'src/common/decorators/permissions.decorator';
import { API_PREFIX, AuthzController } from './authz.controller';

describe('AuthzController', () => {
  let inventory: { list: Mock };
  let registry: { synchronize: Mock; catalogue: Mock };
  let cache: { invalidateAll: Mock };
  let explain: { holdsPermission: Mock; explain: Mock; context: Mock };
  let controller: AuthzController;

  beforeEach(() => {
    inventory = { list: vi.fn() };
    registry = { synchronize: vi.fn(), catalogue: vi.fn() };
    cache = { invalidateAll: vi.fn() };
    explain = {
      holdsPermission: vi.fn(),
      explain: vi.fn(),
      context: vi.fn(() => ({
        now: new Date('2026-12-19T02:00:00Z'),
        ip: '127.0.0.1',
        system: 'console',
        timeZone: 'Asia/Shanghai',
      })),
    };
    controller = new AuthzController(
      inventory as any,
      registry as any,
      cache as any,
      explain as any,
    );
  });

  it('lists the route inventory under the global api prefix and counts undeclared routes', () => {
    inventory.list.mockReturnValue([
      { method: 'GET', path: '/api/users', declaration: 'permission' },
      { method: 'POST', path: '/api/legacy', declaration: 'undeclared' },
      { method: 'GET', path: '/api/auth/login', declaration: 'public' },
    ]);

    expect(controller.routeInventory()).toEqual({
      list: [
        { method: 'GET', path: '/api/users', declaration: 'permission' },
        { method: 'POST', path: '/api/legacy', declaration: 'undeclared' },
        { method: 'GET', path: '/api/auth/login', declaration: 'public' },
      ],
      undeclared: 1,
    });
    expect(inventory.list).toHaveBeenCalledWith('api');
  });

  it('re-syncs the permission registry and drops every cached permission', async () => {
    registry.synchronize.mockResolvedValue({ declared: 3, added: 1, stale: 0 });

    await expect(controller.syncPermissionRegistry()).resolves.toEqual({
      declared: 3,
      added: 1,
      stale: 0,
    });

    expect(cache.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it('keeps the cache when the registry cannot be synchronized', async () => {
    registry.synchronize.mockRejectedValue(new Error('db down'));

    await expect(controller.syncPermissionRegistry()).rejects.toThrow(
      'db down',
    );

    expect(cache.invalidateAll).not.toHaveBeenCalled();
  });

  it('returns the permission catalogue', async () => {
    registry.catalogue.mockResolvedValue([{ key: 'users_read' }]);

    await expect(controller.permissionCatalogue()).resolves.toEqual([
      { key: 'users_read' },
    ]);
  });

  it('drops every cached permission without touching the registry', async () => {
    await expect(controller.invalidatePermissionCache()).resolves.toBeNull();

    expect(cache.invalidateAll).toHaveBeenCalledTimes(1);
    expect(registry.synchronize).not.toHaveBeenCalled();
  });

  it('explains a permission for the caller without needing a permission of its own', async () => {
    const request = {
      user: {
        id: 'u1',
        sessionId: 's1',
        authMode: 'bearer',
        mustChangePassword: false,
      },
      method: 'GET',
      path: '/api/authz/explain',
    };
    const explanation = { allowed: true, roles: [] };
    explain.explain.mockResolvedValue(explanation);

    await expect(
      controller.explainPermission(request as any, {
        permission: 'users_read',
      }),
    ).resolves.toBe(explanation);

    expect(explain.holdsPermission).not.toHaveBeenCalled();
    expect(explain.explain).toHaveBeenCalledWith(
      'u1',
      'users_read',
      explain.context(request),
    );
  });

  it('only lets auditors explain other accounts', async () => {
    const request = {
      user: {
        id: 'u1',
        sessionId: 's1',
        authMode: 'bearer',
        mustChangePassword: false,
      },
    };
    explain.holdsPermission.mockResolvedValue(false);

    const error = await controller
      .explainPermission(request as any, {
        permission: 'users_read',
        userId: 'u2',
      })
      .catch((e) => e);

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({ code: 11016 });
    expect(explain.explain).not.toHaveBeenCalled();

    explain.holdsPermission.mockResolvedValue(true);
    await controller.explainPermission(request as any, {
      permission: 'users_read',
      userId: 'u2',
    });

    expect(explain.holdsPermission).toHaveBeenCalledWith(
      'u1',
      'audit_read',
      expect.anything(),
    );
    expect(explain.explain).toHaveBeenCalledWith(
      'u2',
      'users_read',
      expect.anything(),
    );
  });

  it('declares a permission for each endpoint', () => {
    const reflector = new Reflector();
    const required = (handler: string) =>
      reflector.get<string[]>(
        PERMISSIONS_KEY,
        AuthzController.prototype[handler as keyof AuthzController],
      );

    expect(required('routeInventory')).toEqual(['audit_read']);
    expect(required('explainPermission')).toBeUndefined();
    expect(required('permissionCatalogue')).toEqual(['audit_read']);
    expect(required('syncPermissionRegistry')).toEqual(['roles_update']);
    expect(required('invalidatePermissionCache')).toEqual(['roles_update']);
  });

  it('uses the global prefix that main.ts registers', () => {
    expect(API_PREFIX).toBe('api');
  });
});
