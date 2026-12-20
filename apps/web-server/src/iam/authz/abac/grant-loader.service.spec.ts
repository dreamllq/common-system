import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { NO_GRANTS, GrantLoaderService } from './grant-loader.service';

describe('GrantLoaderService', () => {
  let users: { findOne: Mock };
  let rules: { findByRoleIds: Mock };
  let service: GrantLoaderService;

  beforeEach(() => {
    users = { findOne: vi.fn() };
    rules = { findByRoleIds: vi.fn().mockResolvedValue([]) };
    service = new GrantLoaderService(users as any, rules as any);
  });

  it('loads the roles with their resources and looks up their rules', async () => {
    users.findOne.mockResolvedValue({
      isSuper: false,
      deptId: 'd1',
      roles: [
        {
          id: 'r1',
          name: '运营',
          conditions: { ip: { allow: ['10.0.0.0/8'] } },
          scope: { dept: 'dept' },
          resources: [{ id: 'res-1', key: 'mall_read' }],
          system: { code: 'crm' },
        },
      ],
    });
    rules.findByRoleIds.mockResolvedValue([
      { roleId: 'r1', resourceId: 'res-1', scope: { dept: 'self' } },
    ]);

    await expect(service.load('u1')).resolves.toEqual({
      super: false,
      roles: [
        {
          id: 'r1',
          name: '运营',
          permissions: ['mall_read'],
          conditions: { ip: { allow: ['10.0.0.0/8'] } },
          scope: { dept: 'dept' },
          rules: { mall_read: { scope: { dept: 'self' } } },
          system: 'crm',
        },
      ],
      deptId: 'd1',
    });
    expect(users.findOne).toHaveBeenCalledWith({
      where: { id: 'u1' },
      relations: { roles: { resources: true, system: true } },
    });
    expect(rules.findByRoleIds).toHaveBeenCalledWith(['r1']);
  });

  it('gives a super administrator no roles to evaluate', async () => {
    users.findOne.mockResolvedValue({ isSuper: true, roles: [], deptId: null });

    await expect(service.load('root')).resolves.toEqual({
      super: true,
      roles: [],
      deptId: null,
    });
    expect(rules.findByRoleIds).not.toHaveBeenCalled();
  });

  it('asks for no rules when the account has no role', async () => {
    users.findOne.mockResolvedValue({ isSuper: false, roles: [] });

    await expect(service.load('u1')).resolves.toEqual(NO_GRANTS);
    expect(rules.findByRoleIds).not.toHaveBeenCalled();
  });

  it('treats an account that is not there as having nothing', async () => {
    users.findOne.mockResolvedValue(null);

    await expect(service.load('missing')).resolves.toEqual(NO_GRANTS);
  });
});
