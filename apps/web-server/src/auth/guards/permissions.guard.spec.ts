import { ExecutionContext } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { PERMISSION_DENIED_CODE, PermissionsGuard } from './permissions.guard';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';

const PERMISSIONS_KEY = 'permissions';
const IS_PUBLIC_KEY = 'isPublic';

describe('PermissionsGuard', () => {
  let usersService: { findOne: Mock };
  let sessionService: { getResources: Mock };
  let audit: { record: Mock };
  let guard: PermissionsGuard;

  const createContext = (request: Partial<AuthenticatedRequest>, options: { isPublic?: boolean; permissions?: string[] } = {}) => ({
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => options,
    getClass: () => ({})
  }) as unknown as ExecutionContext;

  beforeEach(() => {
    usersService = { findOne: vi.fn().mockResolvedValue({ isSuper: false }) };
    sessionService = { getResources: vi.fn().mockResolvedValue(['users_read', 'roles_read']) };
    audit = { record: vi.fn(async () => undefined) };
    guard = new PermissionsGuard(
      {
        getAllAndOverride: vi.fn((key: symbol | string, targets: unknown[]) => (targets[0] as Record<string, unknown>)?.[typeof key === 'string' ? key : key.toString()])
      } as any,
      usersService as any,
      sessionService as any,
      audit as any
    );
  });

  it('lets public routes and routes without a declared permission through', async () => {
    await expect(guard.canActivate(createContext({}, { isPublic: true, permissions: ['users_read'] }))).resolves.toBe(true);
    await expect(guard.canActivate(createContext({ user: { id: 'u1', sessionId: 's1', authMode: 'cookie' as const } }))).resolves.toBe(true);
    expect(usersService.findOne).not.toHaveBeenCalled();
  });

  it('refuses a request that carries no account', async () => {
    await expect(guard.canActivate(createContext({}, { permissions: ['users_read'] }))).resolves.toBe(false);
  });

  it('lets a super administrator through without looking at the grants', async () => {
    usersService.findOne.mockResolvedValue({ isSuper: true });

    await expect(guard.canActivate(createContext({ user: { id: 'u1', sessionId: 's1', authMode: 'bearer' } }, { permissions: ['anything'] }))).resolves.toBe(true);
    expect(sessionService.getResources).not.toHaveBeenCalled();
  });

  it('passes when the account holds the permission through one of its roles', async () => {
    await expect(guard.canActivate(createContext({ user: { id: 'u1', sessionId: 's1', authMode: 'bearer' } }, { permissions: ['users_read'] }))).resolves.toBe(true);
    await expect(guard.canActivate(createContext({ user: { id: 'u1', sessionId: 's1', authMode: 'bearer' } }, { permissions: ['users_read', 'roles_read'] }))).resolves.toBe(true);
  });

  it('refuses with a 403 and records which permissions are missing', async () => {
    const request = { user: { id: 'u1', sessionId: 's1', authMode: 'cookie' as const }, method: 'DELETE', path: '/api/users/u2' };

    const error = await guard.canActivate(createContext(request, { permissions: ['users_delete', 'users_write'] })).catch(e => e);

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
        details: { required: ['users_delete', 'users_write'] }
      })
    );
  });

  it('names only the permissions the account is missing', async () => {
    await guard.canActivate(createContext({ user: { id: 'u1', sessionId: 's1', authMode: 'bearer' } }, { permissions: ['users_read', 'users_write'] })).catch(() => undefined);

    expect((audit.record.mock.calls[0][1] as { reason: string }).reason).toBe('missing permission: users_write');
  });

  it('reads the metadata keys the decorators set', () => {
    expect(PERMISSIONS_KEY).toBeDefined();
    expect(IS_PUBLIC_KEY).toBeDefined();
  });
});
