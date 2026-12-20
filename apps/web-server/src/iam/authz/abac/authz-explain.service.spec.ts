import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { loadAuthPolicy } from '../../auth-policy';
import { AuthzExplainService } from './authz-explain.service';
import type { ResolvedPermissions } from './decide';

describe('AuthzExplainService', () => {
  let loader: { load: Mock };
  let service: AuthzExplainService;

  const context = {
    now: new Date('2026-12-19T02:00:00Z'),
    ip: '203.0.113.9',
    system: 'console',
    timeZone: 'Asia/Shanghai',
  };
  const grants: ResolvedPermissions = {
    super: false,
    roles: [
      {
        id: 'r1',
        name: '运营',
        permissions: ['mall_read', 'mall_write'],
        conditions: {
          time: {
            windows: [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }],
          },
          ip: { allow: ['10.0.0.0/8'] },
        },
        scope: { dept: 'all' },
        rules: {
          mall_write: { conditions: { time: null }, scope: { dept: 'self' } },
        },
      },
      {
        id: 'r2',
        name: '访客',
        permissions: ['forum_read'],
        conditions: null,
        scope: { dept: 'dept' },
        rules: {},
      },
    ],
  };

  beforeEach(() => {
    loader = { load: vi.fn() };
    service = new AuthzExplainService(
      loader as any,
      loadAuthPolicy({ NODE_ENV: 'test', LWS_AUTH_TIMEZONE: 'Asia/Shanghai' }),
    );
  });

  it('reads the moment, the address and the time zone of the request and prints the address the way people write it', () => {
    expect(service.context({ ip: '::ffff:203.0.113.9' } as any)).toEqual({
      now: expect.any(Date),
      ip: '203.0.113.9',
      system: 'console',
      timeZone: 'Asia/Shanghai',
    });
  });

  it('explains role by role why a permission is refused, including the dimensions a grant rule lifted', async () => {
    loader.load.mockResolvedValue(grants);

    const explanation = await service.explain('u1', 'mall_write', context);

    expect(explanation).toMatchObject({
      userId: 'u1',
      permission: 'mall_write',
      allowed: false,
      super: false,
      evaluatedAt: '2026-12-19T02:00:00.000Z',
      context: {
        ip: '203.0.113.9',
        system: 'console',
        timeZone: 'Asia/Shanghai',
      },
      scope: { selfOnly: true },
    });
    expect(explanation.roles).toEqual([
      {
        roleId: 'r1',
        roleName: '运营',
        granted: true,
        conditions: { time: null, ip: { allow: ['10.0.0.0/8'] } },
        scope: { dept: 'self' },
        allowed: false,
        failures: [
          { dimension: 'ip', reason: '来源地址 203.0.113.9 不在允许的网段内' },
        ],
      },
      {
        roleId: 'r2',
        roleName: '访客',
        granted: false,
        conditions: null,
        scope: { dept: 'dept' },
        allowed: false,
        failures: [],
      },
    ]);
  });

  it('reports an allowed permission with the scope it resolves to', async () => {
    loader.load.mockResolvedValue(grants);

    const explanation = await service.explain('u1', 'mall_write', {
      ...context,
      ip: '10.0.0.8',
    });

    expect(explanation.allowed).toBe(true);
    expect(explanation.scope).toEqual({
      all: false,
      selfOnly: true,
      ownDept: false,
      ownDeptAndBelow: false,
      deptIds: [],
    });
    expect(explanation.roles[0]).toMatchObject({ allowed: true, failures: [] });
  });

  it('answers for a super administrator without looking at any role', async () => {
    loader.load.mockResolvedValue({
      super: true,
      roles: [],
    } as ResolvedPermissions);

    const explanation = await service.explain('root', 'anything', context);

    expect(explanation).toMatchObject({
      allowed: true,
      super: true,
      roles: [],
      scope: { all: true },
    });
  });

  it('tells whether an account may use a permission right now', async () => {
    loader.load.mockResolvedValue(grants);

    await expect(
      service.holdsPermission('u1', 'mall_write', context),
    ).resolves.toBe(false);
    await expect(
      service.holdsPermission('u1', 'mall_write', {
        ...context,
        ip: '10.0.0.8',
      }),
    ).resolves.toBe(true);

    loader.load.mockResolvedValue({
      super: true,
      roles: [],
    } as ResolvedPermissions);
    await expect(
      service.holdsPermission('root', 'anything', context),
    ).resolves.toBe(true);
  });
});
