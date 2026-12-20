import { ExecutionContext } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { loadAuthPolicy, type AuthPolicy } from 'src/iam/auth-policy';
import { PERMISSION_DENIED_CODE, PERMISSION_UNDECLARED_CODE, PermissionsGuard } from './permissions.guard';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';

const PERMISSIONS_KEY = 'permissions';
const IS_PUBLIC_KEY = 'isPublic';
const IS_AUTHENTICATED_ONLY_KEY = 'isAuthenticatedOnly';

describe('PermissionsGuard', () => {
  let usersService: { findOne: Mock };
  let sessionService: { getResources: Mock };
  let audit: { record: Mock };
  let cache: { resolve: Mock; invalidateAll: Mock; invalidateUser: Mock; allows: Mock };
  let policy: AuthPolicy;
  let guard: PermissionsGuard;
  let metadata: Record<string, unknown>;

  const createContext = (request: Partial<AuthenticatedRequest>) =>
    ({
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => metadata,
      getClass: () => ({})
    }) as unknown as ExecutionContext;

  const declare = (values: Record<string, unknown>) => {
    metadata = values;
  };

  beforeEach(() => {
    usersService = { findOne: vi.fn().mockResolvedValue({ isSuper: false }) };
    sessionService = { getResources: vi.fn().mockResolvedValue(['users_read', 'roles_read']) };
    audit = { record: vi.fn(async () => undefined) };
    policy = loadAuthPolicy({ NODE_ENV: 'test' });
    cache = {
      resolve: vi.fn(async (_userId: string, loader: () => Promise<unknown>) => loader()),
      invalidateAll: vi.fn(),
      invalidateUser: vi.fn(),
      allows: vi.fn((resolved: { super: boolean; permissions: string[] }, permission: string) => resolved.super || resolved.permissions.includes(permission))
    };
    metadata = {};
    guard = new PermissionsGuard(
      {
        getAllAndOverride: vi.fn((key: string, targets: unknown[]) => (targets[0] as Record<string, unknown> | undefined)?.[key])
      } as any,
      usersService as any,
      sessionService as any,
      audit as any,
      policy,
      cache as any
    );
  });

  const account = { id: 'u1', sessionId: 's1', authMode: 'cookie' as const };

  it('lets public routes and routes that only need a login through without loading any grant', async () => {
    declare({ [IS_PUBLIC_KEY]: true, [PERMISSIONS_KEY]: ['users_read'] });
    await expect(guard.canActivate(createContext({}))).resolves.toBe(true);

    declare({ [IS_AUTHENTICATED_ONLY_KEY]: true });
    await expect(guard.canActivate(createContext({ user: account }))).resolves.toBe(true);

    expect(usersService.findOne).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses a request that carries no account', async () => {
    declare({ [PERMISSIONS_KEY]: ['users_read'] });

    await expect(guard.canActivate(createContext({}))).resolves.toBe(false);
  });

  it('resolves the grants of the account through the cache', async () => {
    declare({ [PERMISSIONS_KEY]: ['users_read'] });

    await expect(guard.canActivate(createContext({ user: account }))).resolves.toBe(true);

    expect(cache.resolve).toHaveBeenCalledWith('u1', expect.any(Function));
    await expect(cache.resolve.mock.calls[0][1]()).resolves.toEqual({ super: false, permissions: ['users_read', 'roles_read'] });
  });

  it('passes when the account holds the permission through one of its roles', async () => {
    declare({ [PERMISSIONS_KEY]: ['users_read'] });
    await expect(guard.canActivate(createContext({ user: account }))).resolves.toBe(true);

    declare({ [PERMISSIONS_KEY]: ['users_read', 'roles_read'] });
    await expect(guard.canActivate(createContext({ user: account }))).resolves.toBe(true);
  });

  it('relies on the resolved super flag instead of loading every grant', async () => {
    usersService.findOne.mockResolvedValue({ isSuper: true });
    declare({ [PERMISSIONS_KEY]: ['anything'] });

    await expect(guard.canActivate(createContext({ user: account }))).resolves.toBe(true);

    expect(sessionService.getResources).not.toHaveBeenCalled();
  });

  it('refuses with a 403 and records which permissions are missing', async () => {
    const request = { user: account, method: 'DELETE', path: '/api/users/u2' };
    declare({ [PERMISSIONS_KEY]: ['users_delete', 'users_write'] });

    const error = await guard.canActivate(createContext(request)).catch(e => e);

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toEqual({ message: '没有访问权限', code: PERMISSION_DENIED_CODE });
    expect(audit.record).toHaveBeenCalledWith(
      request,
      expect.objectContaining({
        action: 'access.denied',
        result: 'denied',
        userId: 'u1',
        sessionId: 's1',
        reason: 'missing permission: users_delete, users_write',
        target: 'DELETE /api/users/u2',
        details: { required: ['users_delete', 'users_write'], route: 'DELETE /api/users/u2' }
      })
    );
  });

  it('records the concrete path as target and the route pattern for aggregation', async () => {
    const request = { user: account, method: 'DELETE', path: '/api/users/u2', route: { path: '/api/users/:id' } };
    declare({ [PERMISSIONS_KEY]: ['users_delete'] });

    await guard.canActivate(createContext(request)).catch(() => undefined);

    expect(audit.record).toHaveBeenCalledWith(
      request,
      expect.objectContaining({ target: 'DELETE /api/users/u2', details: { required: ['users_delete'], route: 'DELETE /api/users/:id' } })
    );
  });

  it('names only the permissions the account is missing', async () => {
    declare({ [PERMISSIONS_KEY]: ['users_read', 'users_write'] });
    await guard.canActivate(createContext({ user: account })).catch(() => undefined);

    expect((audit.record.mock.calls[0][1] as { reason: string }).reason).toBe('missing permission: users_write');
  });

  describe('undeclared routes', () => {
    it('are refused in strict mode, for every account including a super administrator', async () => {
      usersService.findOne.mockResolvedValue({ isSuper: true });
      const request = { user: account, method: 'GET', path: '/api/mall/order' };
      declare({});

      const error = await guard.canActivate(createContext(request)).catch(e => e);

      expect(error.getResponse()).toEqual({ message: '接口未登记访问权限', code: PERMISSION_UNDECLARED_CODE });
      expect(audit.record).toHaveBeenCalledWith(
        request,
        expect.objectContaining({ reason: 'undeclared route', target: 'GET /api/mall/order', details: { route: 'GET /api/mall/order' } })
      );
    });

    it('are let through, but recorded, when strict mode is switched off', async () => {
      const relaxed = new PermissionsGuard(
        (guard as any).reflector,
        usersService as any,
        sessionService as any,
        audit as any,
        loadAuthPolicy({ LWS_AUTH_STRICT_PERMISSIONS: '0' }),
        cache as any
      );
      declare({});

      await expect(relaxed.canActivate(createContext({ user: account }))).resolves.toBe(true);

      expect(audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ reason: 'undeclared route' }));
    });
  });
});
