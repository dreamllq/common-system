import { ExecutionContext } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { loadAuthPolicy, type AuthPolicy } from 'src/iam/auth-policy';
import type { Conditions } from 'src/iam/authz/abac/conditions';
import type {
  ResolvedPermissions,
  ResolvedRule,
} from 'src/iam/authz/abac/decide';
import { ALL_DATA, type DataScope } from 'src/iam/authz/abac/scope';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';
import {
  CONSOLE_ONLY_CODE,
  PERMISSION_CONDITIONS_CODE,
  PERMISSION_DENIED_CODE,
  PERMISSION_UNDECLARED_CODE,
  PermissionsGuard,
} from './permissions.guard';

const PERMISSIONS_KEY = 'permissions';
const IS_PUBLIC_KEY = 'isPublic';
const IS_AUTHENTICATED_ONLY_KEY = 'isAuthenticatedOnly';

const WORK_HOURS: Conditions = {
  time: { windows: [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }] },
};

describe('PermissionsGuard', () => {
  let grants: { load: Mock };
  let audit: { record: Mock };
  let cache: { resolve: Mock; invalidateAll: Mock; invalidateUser: Mock };
  let policy: AuthPolicy;
  let guard: PermissionsGuard;
  let metadata: Record<string, unknown>;

  const createContext = (request: Partial<AuthenticatedRequest>) =>
    ({
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => metadata,
      getClass: () => ({}),
    }) as unknown as ExecutionContext;

  const declare = (values: Record<string, unknown>) => {
    metadata = values;
  };

  const role = (
    id: string,
    name: string,
    permissions: string[],
    extra: {
      conditions?: Conditions | null;
      scope?: DataScope;
      rules?: Record<string, ResolvedRule>;
    } = {},
  ) => ({
    id,
    name,
    permissions,
    conditions: extra.conditions ?? null,
    scope: extra.scope ?? ALL_DATA,
    rules: extra.rules ?? {},
  });

  const grant = (roles: ReturnType<typeof role>[], isSuper = false) =>
    grants.load.mockResolvedValue({
      super: isSuper,
      roles,
    } as ResolvedPermissions);

  beforeEach(() => {
    grants = { load: vi.fn() };
    audit = { record: vi.fn(async () => undefined) };
    policy = loadAuthPolicy({
      NODE_ENV: 'test',
      LWS_AUTH_TIMEZONE: 'Asia/Shanghai',
    });
    cache = {
      resolve: vi.fn(async (_userId: string, loader: () => Promise<unknown>) =>
        loader(),
      ),
      invalidateAll: vi.fn(),
      invalidateUser: vi.fn(),
    };
    metadata = {};
    guard = new PermissionsGuard(
      {
        getAllAndOverride: vi.fn(
          (key: string, targets: unknown[]) =>
            (targets[0] as Record<string, unknown> | undefined)?.[key],
        ),
      } as any,
      grants as any,
      audit as any,
      policy,
      cache as any,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const account = {
    id: 'u1',
    sessionId: 's1',
    authMode: 'cookie' as const,
    mustChangePassword: false,
  };

  it('lets public routes and routes that only need a login through without loading any grant', async () => {
    declare({ [IS_PUBLIC_KEY]: true, [PERMISSIONS_KEY]: ['users_read'] });
    await expect(guard.canActivate(createContext({}))).resolves.toBe(true);

    declare({ [IS_AUTHENTICATED_ONLY_KEY]: true });
    await expect(
      guard.canActivate(createContext({ user: account })),
    ).resolves.toBe(true);

    expect(grants.load).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses a request that carries no account', async () => {
    declare({ [PERMISSIONS_KEY]: ['users_read'] });

    await expect(guard.canActivate(createContext({}))).resolves.toBe(false);
  });

  it('resolves the grants of the account through the cache and hands the data scope to the route', async () => {
    grant([
      role('r1', '编辑', ['users_read', 'users_write'], {
        scope: { dept: 'dept' },
      }),
    ]);
    const request = { user: account, method: 'GET', path: '/api/users' };
    declare({ [PERMISSIONS_KEY]: ['users_read'] });

    await expect(
      guard.canActivate(createContext(request as AuthenticatedRequest)),
    ).resolves.toBe(true);

    expect(cache.resolve).toHaveBeenCalledWith('u1', expect.any(Function));
    expect(grants.load).toHaveBeenCalledWith('u1');
    expect((request as AuthenticatedRequest).authz).toEqual({
      scope: {
        all: false,
        selfOnly: false,
        ownDept: true,
        ownDeptAndBelow: false,
        deptIds: [],
      },
      roleIds: ['r1'],
      deptId: null,
    });
  });

  it('gives a super administrator everything', async () => {
    grant([], true);
    const request = { user: account, method: 'DELETE', path: '/api/users/u2' };
    declare({ [PERMISSIONS_KEY]: ['anything'] });

    await expect(
      guard.canActivate(createContext(request as AuthenticatedRequest)),
    ).resolves.toBe(true);

    expect((request as AuthenticatedRequest).authz).toEqual({
      scope: {
        all: true,
        selfOnly: false,
        ownDept: true,
        ownDeptAndBelow: true,
        deptIds: [],
      },
      roleIds: [],
      deptId: null,
    });
    expect(grants.load).toHaveBeenCalledTimes(1);
  });

  it('refuses with a 403 and records which permissions are missing', async () => {
    grant([role('r1', '查看', ['users_read'])]);
    const request = { user: account, method: 'DELETE', path: '/api/users/u2' };
    declare({ [PERMISSIONS_KEY]: ['users_delete', 'users_write'] });

    const error = await guard
      .canActivate(createContext(request as AuthenticatedRequest))
      .catch((e) => e);

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toEqual({
      message: '没有访问权限',
      code: PERMISSION_DENIED_CODE,
    });
    expect(audit.record).toHaveBeenCalledWith(
      request,
      expect.objectContaining({
        action: 'access.denied',
        result: 'denied',
        userId: 'u1',
        sessionId: 's1',
        reason: 'missing permission: users_delete, users_write',
        target: 'DELETE /api/users/u2',
        details: {
          required: ['users_delete', 'users_write'],
          route: 'DELETE /api/users/u2',
          blocked: [],
        },
      }),
    );
    expect((request as AuthenticatedRequest).authz).toBeUndefined();
  });

  it('names only the permissions the account is missing', async () => {
    grant([role('r1', '编辑', ['users_read', 'roles_read'])]);
    declare({ [PERMISSIONS_KEY]: ['users_read', 'users_write'] });
    await guard
      .canActivate(createContext({ user: account } as AuthenticatedRequest))
      .catch(() => undefined);

    expect((audit.record.mock.calls[0][1] as { reason: string }).reason).toBe(
      'missing permission: users_write',
    );
  });

  describe('role conditions', () => {
    it('hold a role back outside its time window and say why', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-19T02:00:00Z'));
      grant([role('r1', '运营', ['mall_read'], { conditions: WORK_HOURS })]);
      const request = { user: account, method: 'GET', path: '/api/mall/shop' };
      declare({ [PERMISSIONS_KEY]: ['mall_read'] });

      const error = await guard
        .canActivate(createContext(request as AuthenticatedRequest))
        .catch((e) => e);

      expect(error.getStatus()).toBe(403);
      expect(error.getResponse()).toMatchObject({
        code: PERMISSION_CONDITIONS_CODE,
        details: {
          reason: expect.stringContaining(
            '运营（访问时段：仅允许 周一周二周三周四周五 09:00-18:00',
          ),
        },
      });
      expect((audit.record.mock.calls[0][1] as { reason: string }).reason).toBe(
        `role conditions failed: ${(error.getResponse() as { details: { reason: string } }).details.reason}`,
      );
      expect(
        (audit.record.mock.calls[0][1] as { details: { blocked: unknown[] } })
          .details.blocked,
      ).toEqual([
        {
          role: '运营',
          permission: 'mall_read',
          failures: [{ dimension: 'time', reason: expect.any(String) }],
        },
      ]);
    });

    it('let the same role through inside its time window', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-16T02:00:00Z'));
      grant([role('r1', '运营', ['mall_read'], { conditions: WORK_HOURS })]);
      declare({ [PERMISSIONS_KEY]: ['mall_read'] });

      await expect(
        guard.canActivate(
          createContext({
            user: account,
            ip: '203.0.113.9',
          } as AuthenticatedRequest),
        ),
      ).resolves.toBe(true);
    });

    it('judge the source address against the networks of the role', async () => {
      grant([
        role('r1', '内网', ['bi_read'], {
          conditions: { ip: { allow: ['10.0.0.0/8'] } },
        }),
      ]);
      declare({ [PERMISSIONS_KEY]: ['bi_read'] });

      const outside = await guard
        .canActivate(
          createContext({
            user: account,
            method: 'GET',
            path: '/api/bi',
            ip: '203.0.113.9',
          } as AuthenticatedRequest),
        )
        .catch((e) => e);
      expect(outside.getResponse()).toMatchObject({
        code: PERMISSION_CONDITIONS_CODE,
        details: {
          reason: '内网（来源网络：来源地址 203.0.113.9 不在允许的网段内）',
        },
      });

      await expect(
        guard.canActivate(
          createContext({
            user: account,
            method: 'GET',
            path: '/api/bi',
            ip: '10.2.3.4',
          } as AuthenticatedRequest),
        ),
      ).resolves.toBe(true);
    });

    it('take a second role without conditions as enough and merge only the roles that matched', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-19T02:00:00Z'));
      grant([
        role('r1', '运营', ['mall_read'], {
          conditions: WORK_HOURS,
          scope: { dept: 'all' },
        }),
        role('r2', '访客', ['mall_read'], { scope: { dept: 'self' } }),
      ]);
      const request = { user: account, method: 'GET', path: '/api/mall/shop' };
      declare({ [PERMISSIONS_KEY]: ['mall_read'] });

      await expect(
        guard.canActivate(createContext(request as AuthenticatedRequest)),
      ).resolves.toBe(true);

      expect((request as AuthenticatedRequest).authz).toEqual({
        scope: {
          all: false,
          selfOnly: true,
          ownDept: false,
          ownDeptAndBelow: false,
          deptIds: [],
        },
        roleIds: ['r2'],
        deptId: null,
      });
    });

    it('fail closed for a condition nobody can interpret', async () => {
      grant([
        role('r1', '旧角色', ['bi_read'], {
          conditions: { device: 'trusted' } as unknown as Conditions,
        }),
      ]);
      declare({ [PERMISSIONS_KEY]: ['bi_read'] });

      const error = await guard
        .canActivate(createContext({ user: account } as AuthenticatedRequest))
        .catch((e) => e);

      expect(error.getResponse()).toMatchObject({
        code: PERMISSION_CONDITIONS_CODE,
        details: { reason: '旧角色（device：无法识别的条件，按不满足处理）' },
      });
    });
  });

  describe('grant rules', () => {
    it('lift the time restriction of the role for one permission and keep it for the others', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-19T02:00:00Z'));
      grant([
        role('r1', '运营', ['mall_read', 'mall_write'], {
          conditions: WORK_HOURS,
          rules: { mall_read: { conditions: { time: null } } },
        }),
      ]);

      declare({ [PERMISSIONS_KEY]: ['mall_read'] });
      await expect(
        guard.canActivate(
          createContext({ user: account } as AuthenticatedRequest),
        ),
      ).resolves.toBe(true);

      declare({ [PERMISSIONS_KEY]: ['mall_write'] });
      await expect(
        guard.canActivate(
          createContext({ user: account } as AuthenticatedRequest),
        ),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('narrow one permission of an otherwise unconditional role', async () => {
      grant([
        role('r1', '编辑', ['bi_read', 'bi_write'], {
          rules: {
            bi_write: {
              conditions: { ip: { deny: ['127.0.0.1'] } },
              scope: { dept: 'self' },
            },
          },
        }),
      ]);

      declare({ [PERMISSIONS_KEY]: ['bi_write'] });
      const request = {
        user: account,
        method: 'POST',
        path: '/api/bi',
        ip: '127.0.0.1',
      };
      const error = await guard
        .canActivate(createContext(request as AuthenticatedRequest))
        .catch((e) => e);
      expect(error.getResponse()).toMatchObject({
        code: PERMISSION_CONDITIONS_CODE,
      });

      const allowed = {
        user: account,
        method: 'POST',
        path: '/api/bi',
        ip: '10.0.0.9',
      };
      await expect(
        guard.canActivate(createContext(allowed as AuthenticatedRequest)),
      ).resolves.toBe(true);
      expect((allowed as AuthenticatedRequest).authz).toMatchObject({
        scope: { selfOnly: true, ownDept: false },
      });

      declare({ [PERMISSIONS_KEY]: ['bi_read'] });
      const read = {
        user: account,
        method: 'GET',
        path: '/api/bi',
        ip: '127.0.0.1',
      };
      await expect(
        guard.canActivate(createContext(read as AuthenticatedRequest)),
      ).resolves.toBe(true);
      expect((read as AuthenticatedRequest).authz).toMatchObject({
        scope: { all: true },
      });
    });

    it('keep the restrictions of the role for the dimensions the rule does not mention', async () => {
      grant([
        role('r1', '运营', ['mall_read'], {
          conditions: { ...WORK_HOURS, ip: { allow: ['10.0.0.0/8'] } },
          rules: { mall_read: { conditions: { time: null } } },
        }),
      ]);
      declare({ [PERMISSIONS_KEY]: ['mall_read'] });

      const foreign = await guard
        .canActivate(
          createContext({
            user: account,
            ip: '203.0.113.9',
          } as AuthenticatedRequest),
        )
        .catch((e) => e);
      expect(foreign.getResponse()).toMatchObject({
        code: PERMISSION_CONDITIONS_CODE,
        details: {
          reason: '运营（来源网络：来源地址 203.0.113.9 不在允许的网段内）',
        },
      });
      await expect(
        guard.canActivate(
          createContext({
            user: account,
            ip: '10.0.0.1',
          } as AuthenticatedRequest),
        ),
      ).resolves.toBe(true);
    });
  });

  it('records the concrete path as target and the route pattern for aggregation', async () => {
    grant([role('r1', '查看', ['users_read'])]);
    const request = {
      user: account,
      method: 'DELETE',
      path: '/api/users/u2',
      route: { path: '/api/users/:id' },
    };
    declare({ [PERMISSIONS_KEY]: ['users_delete'] });

    await guard
      .canActivate(createContext(request as AuthenticatedRequest))
      .catch(() => undefined);

    expect(audit.record).toHaveBeenCalledWith(
      request,
      expect.objectContaining({
        target: 'DELETE /api/users/u2',
        details: {
          required: ['users_delete'],
          route: 'DELETE /api/users/:id',
          blocked: [],
        },
      }),
    );
  });

  it('refuses console routes for a session of another system, whoever the account is', async () => {
    grant([], true);
    const request = { user: { ...account, system: 'client' }, method: 'GET', path: '/api/users' };
    declare({ [PERMISSIONS_KEY]: ['users_read'] });

    const error = await guard.canActivate(createContext(request as AuthenticatedRequest)).catch(e => e);

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toEqual({ message: '该接口属于控制台，请从控制台登录', code: 11028 });
    expect(grants.load).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      request,
      expect.objectContaining({ action: 'access.denied', result: 'denied', userId: 'u1', reason: 'a session of the system "client" may not call console routes' })
    );
  });

  it('reads the public and self service routes with a session of any system', async () => {
    declare({ [IS_AUTHENTICATED_ONLY_KEY]: true });

    await expect(guard.canActivate(createContext({ user: { ...account, system: 'client' } } as AuthenticatedRequest))).resolves.toBe(true);
  });

  it('judges the source-system condition against the system of the session', async () => {
    grant([role('r1', '本系统', ['users_read'], { conditions: { systems: ['client'] } })]);
    declare({ [PERMISSIONS_KEY]: ['users_read'] });

    const error = await guard.canActivate(createContext({ user: account } as AuthenticatedRequest)).catch(e => e);

    expect(error.getResponse()).toMatchObject({ code: 11023, details: { reason: '本系统（来源系统：仅允许从 client 访问，当前来自 console）' } });

    grant([role('r1', '本系统', ['users_read'], { conditions: { systems: ['console'] } })]);
    await expect(guard.canActivate(createContext({ user: account } as AuthenticatedRequest))).resolves.toBe(true);
  });

  describe('undeclared routes', () => {
    it('are refused in strict mode, for every account including a super administrator', async () => {
      grant([], true);
      const request = { user: account, method: 'GET', path: '/api/mall/order' };
      declare({});

      const error = await guard
        .canActivate(createContext(request as AuthenticatedRequest))
        .catch((e) => e);

      expect(error.getResponse()).toEqual({
        message: '接口未登记访问权限',
        code: PERMISSION_UNDECLARED_CODE,
      });
      expect(grants.load).not.toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        request,
        expect.objectContaining({
          reason: 'undeclared route',
          target: 'GET /api/mall/order',
          details: { route: 'GET /api/mall/order' },
        }),
      );
    });

    it('are let through, but recorded, when strict mode is switched off', async () => {
      const relaxed = new PermissionsGuard(
        (guard as any).reflector,
        grants as any,
        audit as any,
        loadAuthPolicy({ LWS_AUTH_STRICT_PERMISSIONS: '0' }),
        cache as any,
      );
      declare({});

      await expect(
        relaxed.canActivate(createContext({ user: account })),
      ).resolves.toBe(true);

      expect(audit.record).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ reason: 'undeclared route' }),
      );
    });
  });
});
