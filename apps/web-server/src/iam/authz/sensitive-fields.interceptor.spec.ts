import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { MaskSensitiveFields } from 'src/common/decorators/mask-sensitive-fields.decorator';
import type { AuthenticatedRequest } from '../guards/request-guards';
import type { ResolvedPermissions } from './abac/decide';
import { SensitiveFieldsInterceptor } from './sensitive-fields.interceptor';

class Routes {
  plain() {}

  @MaskSensitiveFields()
  masked() {}
}

describe('SensitiveFieldsInterceptor', () => {
  let grants: { load: Mock };
  let cache: { resolve: Mock };
  let interceptor: SensitiveFieldsInterceptor;

  const contextFor = (
    handler: () => unknown,
    request: Partial<AuthenticatedRequest>,
  ) =>
    ({
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => handler,
      getClass: () => Routes,
    }) as unknown as ExecutionContext;

  const role = (permissions: string[]): ResolvedPermissions => ({
    super: false,
    deptId: null,
    roles: [
      {
        id: 'r1',
        name: 'r',
        permissions,
        conditions: null,
        scope: { dept: 'all' },
        rules: {},
      },
    ],
  });
  const user = {
    id: 'u1',
    sessionId: 's1',
    authMode: 'bearer' as const,
    mustChangePassword: false,
  };
  const body = () => ({
    code: 200,
    data: {
      list: [
        { id: 'u2', mobile: '13800001234' },
        { id: 'u1', mobile: '13900005678' },
      ],
    },
  });
  const last = (observable: { toPromise(): Promise<unknown> }) =>
    observable.toPromise();

  beforeEach(() => {
    grants = { load: vi.fn() };
    cache = {
      resolve: vi.fn(async (_userId: string, loader: () => Promise<unknown>) =>
        loader(),
      ),
    };
    interceptor = new SensitiveFieldsInterceptor(
      new Reflector(),
      grants as any,
      cache as any,
    );
  });

  it('does not look at the grants or the body of a route that is not marked', async () => {
    const payload = body();

    await expect(
      last(
        interceptor.intercept(contextFor(Routes.prototype.plain, { user }), {
          handle: () => of(payload),
        }),
      ),
    ).resolves.toBe(payload);

    expect(grants.load).not.toHaveBeenCalled();
    expect(payload.data.list[0].mobile).toBe('13800001234');
  });

  it('masks the fields for an account without the permission and leaves its own record alone', async () => {
    grants.load.mockResolvedValue(role(['users_read']));

    const payload = (await last(
      interceptor.intercept(contextFor(Routes.prototype.masked, { user }), {
        handle: () => of(body()),
      }),
    )) as ReturnType<typeof body>;

    expect(grants.load).toHaveBeenCalledWith('u1');
    expect(payload.data.list[0]).toEqual({ id: 'u2', mobile: '138****1234' });
    expect(payload.data.list[1]).toEqual({ id: 'u1', mobile: '13900005678' });
  });

  it('shows everything to a super administrator and to an account that holds the permission', async () => {
    grants.load.mockResolvedValue({ super: true, roles: [], deptId: null });

    const plain = (await last(
      interceptor.intercept(contextFor(Routes.prototype.masked, { user }), {
        handle: () => of(body()),
      }),
    )) as ReturnType<typeof body>;

    expect(plain.data.list[0].mobile).toBe('13800001234');

    grants.load.mockResolvedValue(role(['users_read', 'sensitive_mobile']));
    const allowed = (await last(
      interceptor.intercept(contextFor(Routes.prototype.masked, { user }), {
        handle: () => of(body()),
      }),
    )) as ReturnType<typeof body>;

    expect(allowed.data.list[0].mobile).toBe('13800001234');
  });

  it('honours the conditions attached to the permission and skips anonymous and empty responses', async () => {
    grants.load.mockResolvedValue({
      super: false,
      deptId: null,
      roles: [
        {
          id: 'r1',
          name: '内网',
          permissions: ['sensitive_mobile'],
          conditions: { ip: { allow: ['10.0.0.0/8'] } },
          scope: { dept: 'all' },
          rules: {},
        },
      ],
    });

    const blocked = (await last(
      interceptor.intercept(
        contextFor(Routes.prototype.masked, { user, ip: '203.0.113.9' }),
        { handle: () => of(body()) },
      ),
    )) as ReturnType<typeof body>;

    expect(blocked.data.list[0].mobile).toBe('138****1234');

    const anonymous = {
      code: 200,
      data: { list: [{ mobile: '13800001234' }] },
    };
    await expect(
      last(
        interceptor.intercept(contextFor(Routes.prototype.masked, {}), {
          handle: () => of(anonymous),
        }),
      ),
    ).resolves.toBe(anonymous);
    expect(anonymous.data.list[0].mobile).toBe('13800001234');
    expect(grants.load).toHaveBeenCalledTimes(1);
  });
});
