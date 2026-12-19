import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionService } from './api';
import { getUser } from './user';
import { checkPermission, init } from './permission';

vi.mock('./api', () => ({
  SessionService: { getResources: vi.fn() }
}));

vi.mock('./user', () => ({
  getUser: vi.fn()
}));

const getResources = SessionService.getResources as unknown as ReturnType<typeof vi.fn>;
const mockedGetUser = getUser as unknown as ReturnType<typeof vi.fn>;

describe('permission', () => {
  beforeEach(() => {
    vi.resetModules();
    getResources.mockReset();
    mockedGetUser.mockReset();
  });

  it('denies keys when no resources were loaded', async () => {
    getResources.mockResolvedValue({ data: { data: ['users_read'] } });

    const permission = await import('./permission');

    expect(permission.checkPermission('users_read')).toBe(false);
  });

  it('loads the resources of the current user once', async () => {
    getResources.mockResolvedValue({ data: { data: ['users_read'] } });

    const permission = await import('./permission');
    await permission.init();
    await permission.init();

    expect(getResources).toHaveBeenCalledTimes(1);
    expect(permission.checkPermission('users_read')).toBe(true);
    expect(permission.checkPermission('roles_read')).toBe(false);
  });

  it('grants a super administrator everything without a resource list', async () => {
    mockedGetUser.mockReturnValue({ id: 'u1', isSuper: true });

    const permission = await import('./permission');

    expect(permission.checkPermission('anything-at-all')).toBe(true);
    expect(getResources).not.toHaveBeenCalled();
  });
});
