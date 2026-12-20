import { describe, expect, it } from 'vitest';
import { type ConditionContext, type Conditions } from './conditions';
import {
  decide,
  NO_SCOPE,
  permissionKeysOf,
  resolveRoles,
  type ResolvedPermissions,
} from './decide';
import { ALL_DATA, EVERYTHING } from './scope';

const WORK_HOURS: Conditions = {
  time: { windows: [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }] },
};

const saturday: ConditionContext = {
  now: new Date('2026-12-19T02:00:00Z'),
  ip: '10.0.0.8',
  system: 'console',
  timeZone: 'Asia/Shanghai',
};
const monday: ConditionContext = {
  ...saturday,
  now: new Date('2026-12-14T02:00:00Z'),
};

describe('resolveRoles', () => {
  it('turns the resources of a role into permission keys and hangs the grant rules under those keys', () => {
    const [role] = resolveRoles(
      [
        {
          id: 'r1',
          name: '运营',
          conditions: WORK_HOURS,
          scope: { dept: 'custom', deptIds: ['d1', 'd1'] },
          system: { code: 'crm' },
          resources: [
            { id: 'res-1', key: 'mall_read' },
            { id: 'res-2', key: 'mall_write' },
            { id: 'res-1', key: 'mall_read' },
          ],
        },
      ],
      [
        {
          roleId: 'r1',
          resourceId: 'res-2',
          conditions: { ip: { allow: ['10.0.0.0/8'] } },
          scope: { dept: 'self' },
        },
        { roleId: 'r1', resourceId: 'res-gone', conditions: { time: null } },
        { roleId: 'other', resourceId: 'res-1', conditions: { time: null } },
      ],
    );

    expect(role).toEqual({
      id: 'r1',
      name: '运营',
      permissions: ['mall_read', 'mall_write'],
      conditions: WORK_HOURS,
      scope: { dept: 'custom', deptIds: ['d1'] },
      rules: {
        mall_write: {
          conditions: { ip: { allow: ['10.0.0.0/8'] } },
          scope: { dept: 'self' },
        },
      },
      system: 'crm',
    });
  });

  it('treats a role without a scope as unrestricted', () => {
    const [role] = resolveRoles([{ id: 'r1', name: 'x', resources: [] }], []);
    expect(role).toMatchObject({
      permissions: [],
      conditions: null,
      scope: ALL_DATA,
      rules: {},
    });
  });
});

describe('decide', () => {
  const base: ResolvedPermissions = {
    super: false,
    roles: [
      {
        id: 'r1',
        name: '运营',
        permissions: ['mall_read', 'mall_write', 'forum_read'],
        conditions: WORK_HOURS,
        scope: { dept: 'all' },
        rules: {
          forum_read: { conditions: { time: null }, scope: { dept: 'self' } },
        },
      },
      {
        id: 'r2',
        name: '访客',
        permissions: ['mall_read'],
        conditions: null,
        scope: { dept: 'self' },
        rules: {},
      },
    ],
  };

  it('allows a permission when one role passes and takes the scope from the roles that passed', () => {
    const decision = decide(base, ['mall_read'], saturday);

    expect(decision.allowed).toBe(true);
    expect(decision.matched.map((view) => view.roleName)).toEqual(['访客']);
    expect(decision.blocked.map((view) => view.roleName)).toEqual(['运营']);
    expect(decision.missing).toEqual([]);
    expect(decision.scope).toMatchObject({ selfOnly: true, ownDept: false });
  });

  it('merges the scopes of every passing role when several pass', () => {
    const decision = decide(base, ['mall_read'], monday);

    expect(decision.matched.map((view) => view.roleName)).toEqual([
      '运营',
      '访客',
    ]);
    expect(decision.scope).toEqual(EVERYTHING);
  });

  it('tells a permission nobody holds from one that is held but held back', () => {
    expect(decide(base, ['users_delete'], monday)).toEqual({
      allowed: false,
      matched: [],
      blocked: [],
      missing: ['users_delete'],
      scope: NO_SCOPE,
    });

    const blocked = decide(
      { super: false, roles: [base.roles[0]] },
      ['mall_read'],
      saturday,
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.missing).toEqual(['mall_read']);
    expect(
      blocked.blocked[0].failures.map((failure) => failure.dimension),
    ).toEqual(['time']);
  });

  it('only counts the roles that belong to the system the request comes from', () => {
    const roles = {
      ...base,
      roles: [{ ...base.roles[0], system: 'crm' }, base.roles[1]],
    };

    expect(decide(roles, ['mall_write'], monday).allowed).toBe(false);
    expect(
      decide(roles, ['mall_write'], { ...monday, system: 'crm' }).allowed,
    ).toBe(true);
    expect(decide(roles, ['mall_read'], monday).allowed).toBe(true);
  });

  it('needs every required permission and says which ones are missing', () => {
    const decision = decide(base, ['mall_read', 'users_delete'], monday);

    expect(decision.allowed).toBe(false);
    expect(decision.missing).toEqual(['users_delete']);
    expect(decision.scope).toEqual(NO_SCOPE);
  });

  it('applies the grant rule of a role in place of the role conditions for that permission only', () => {
    const grantRule = decide(
      { super: false, roles: [base.roles[0]] },
      ['forum_read'],
      saturday,
    );

    expect(grantRule.allowed).toBe(true);
    expect(grantRule.matched[0]).toMatchObject({
      conditions: { time: null },
      scope: { dept: 'self' },
    });
    expect(grantRule.scope).toMatchObject({ selfOnly: true, ownDept: false });
    expect(
      decide({ super: false, roles: [base.roles[0]] }, ['mall_write'], saturday)
        .allowed,
    ).toBe(false);
  });

  it('asks for nothing when no permission is required', () => {
    expect(decide(base, [], saturday)).toEqual({
      allowed: true,
      matched: [],
      blocked: [],
      missing: [],
      scope: EVERYTHING,
    });
  });

  it('lists the permission keys of an account once each', () => {
    expect(permissionKeysOf(base)).toEqual([
      'forum_read',
      'mall_read',
      'mall_write',
    ]);
  });
});
