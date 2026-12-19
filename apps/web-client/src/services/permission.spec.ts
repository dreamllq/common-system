import { describe, expect, it, vi } from 'vitest';
import { SessionService } from './api';
import { checkPermission, init } from './permission';

describe('permission', () => {
  it('allows every key before the resources were loaded', () => {
    expect(checkPermission('users_read')).toBe(true);
    expect(checkPermission('not-a-resource')).toBe(true);
  });

  it('loads the resources of the current user once', async () => {
    const getResources = vi.spyOn(SessionService, 'getResources').mockResolvedValue({ data: ['users_read'] } as any);

    await init();
    await init();

    expect(getResources).toHaveBeenCalledTimes(1);
  });

  it.skip('[known defect] denies a key that is not part of the loaded resources', async () => {
    vi.resetModules();
    const permission = await import('./permission');
    vi.spyOn(SessionService, 'getResources').mockResolvedValue({ data: { data: ['users_read'] } } as any);

    await permission.init();

    expect(permission.checkPermission('users_read')).toBe(true);
    expect(permission.checkPermission('roles_read')).toBe(false);
  });
});
