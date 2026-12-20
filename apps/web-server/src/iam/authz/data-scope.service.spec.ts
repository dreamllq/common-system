import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { AuthenticatedRequest } from '../guards/request-guards';
import type { EffectiveScope } from './abac/scope';
import {
  DataScopeService,
  EVERYTHING,
  type ScopeConstraint,
} from './data-scope.service';

const request = (
  scope: Partial<EffectiveScope>,
  userId: string,
  deptId: string | null,
): AuthenticatedRequest =>
  ({
    user: {
      id: userId,
      sessionId: 's1',
      authMode: 'bearer',
      mustChangePassword: false,
    },
    authz: {
      scope: {
        all: false,
        selfOnly: false,
        ownDept: false,
        ownDeptAndBelow: false,
        deptIds: [],
        ...scope,
      },
      roleIds: ['r1'],
      deptId,
    },
  }) as unknown as AuthenticatedRequest;

const inValues = (where: unknown): unknown[] =>
  (where as { _value: unknown[] })._value;

describe('DataScopeService', () => {
  let departments: { descendantsOf: Mock };
  let service: DataScopeService;

  beforeEach(() => {
    departments = { descendantsOf: vi.fn().mockResolvedValue([]) };
    service = new DataScopeService(departments as any);
  });

  describe('of', () => {
    it('leaves everything alone when the guard attached no scope or an unrestricted one', async () => {
      await expect(service.of(undefined)).resolves.toEqual(EVERYTHING);
      await expect(
        service.of(request({ all: true }, 'u1', 'd1')),
      ).resolves.toEqual(EVERYTHING);
    });

    it('narrows to the own account for a self only range', async () => {
      await expect(
        service.of(request({ selfOnly: true }, 'u1', 'd1')),
      ).resolves.toEqual({ all: false, userId: 'u1', deptIds: null });
    });

    it('adds the own department and its sub departments when the range asks for them', async () => {
      departments.descendantsOf.mockResolvedValue([
        { id: 'd11' },
        { id: 'd12' },
      ]);
      const scope = {
        ownDept: true,
        ownDeptAndBelow: true,
      } as Partial<EffectiveScope>;

      await expect(service.of(request(scope, 'u1', 'd1'))).resolves.toEqual({
        all: false,
        userId: 'u1',
        deptIds: ['d1', 'd11', 'd12'],
      });
      await expect(
        service.of(request({ ownDept: true }, 'u1', 'd1')),
      ).resolves.toEqual({ all: false, userId: 'u1', deptIds: ['d1'] });
      await expect(
        service.of(request({ deptIds: ['d7'] }, 'u1', null)),
      ).resolves.toEqual({ all: false, userId: 'u1', deptIds: ['d7'] });
    });
  });

  describe('where fragments', () => {
    const own: ScopeConstraint = {
      all: false,
      userId: 'u1',
      deptIds: ['d1', 'd2'],
    };
    const self: ScopeConstraint = { all: false, userId: 'u1', deptIds: null };

    it('keep the filters of a route untouched for an unrestricted account', () => {
      expect(service.where(EVERYTHING, { name: 'x' })).toEqual({ name: 'x' });
      expect(service.ownerFragments(EVERYTHING)).toEqual([]);
      expect(service.selfFragments(EVERYTHING)).toEqual([]);
    });

    it('turn the range into an either-or over the owner and the departments of the owner', () => {
      const where = service.where(own, { name: 'x' }) as Record<
        string,
        unknown
      >[];
      expect(where).toHaveLength(2);
      expect(where[0]).toEqual({ name: 'x', creator: { id: 'u1' } });
      expect(
        inValues((where[1].creator as Record<string, unknown>).deptId),
      ).toEqual(['d1', 'd2']);
      expect(service.where(self, { name: 'x' })).toEqual([
        { name: 'x', creator: { id: 'u1' } },
      ]);
      expect(service.where(own, {}, 'user')).toHaveLength(2);
    });

    it('describe the account itself for lists of accounts', () => {
      const where = service.selfFragments(own);
      expect(where[0]).toEqual({ id: 'u1' });
      expect(inValues((where[1] as Record<string, unknown>).deptId)).toEqual([
        'd1',
        'd2',
      ]);
      expect(service.selfFragments(self)).toEqual([{ id: 'u1' }]);
    });
  });

  describe('ownership', () => {
    const own: ScopeConstraint = { all: false, userId: 'u1', deptIds: ['d1'] };

    it('accepts an account without range, a record of the own account and one of the own departments', () => {
      expect(service.owns(EVERYTHING, { creator: { id: 'someone' } })).toBe(
        true,
      );
      expect(service.owns(own, { creator: { id: 'u1', deptId: 'd9' } })).toBe(
        true,
      );
      expect(service.owns(own, { creator: { id: 'u2', deptId: 'd1' } })).toBe(
        true,
      );
      expect(service.owns(own, { id: 'u1', deptId: null })).toBe(true);
    });

    it('refuses a record of another account outside the departments', () => {
      expect(service.owns(own, { creator: { id: 'u2', deptId: 'd2' } })).toBe(
        false,
      );
      expect(service.owns(own, { creator: { id: 'u2', deptId: null } })).toBe(
        false,
      );
      expect(service.owns(own, { creator: null, id: 'u2' })).toBe(false);
    });

    it('lets a missing record pass so the route can answer 404 itself and refuses a present one with 403', () => {
      expect(() => service.assertWithin(own, null)).not.toThrow();
      let status = 0;
      let body: unknown;
      try {
        service.assertWithin(own, { creator: { id: 'u2' } });
      } catch (e) {
        status = (e as { getStatus(): number }).getStatus();
        body = (e as { getResponse(): unknown }).getResponse();
      }
      expect(status).toBe(403);
      expect(body).toEqual({ message: '目标不在你的数据范围内', code: 11024 });
    });
  });
});
