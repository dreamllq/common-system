import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { GrantRuleService } from './grant-rule.service';

const KNOWN = ['users_read', 'users_write', 'users_delete'];

describe('GrantRuleService', () => {
  let repository: { find: Mock; create: Mock; delete: Mock };
  let resources: { findOne: Mock };
  let manager: { getRepository: Mock };
  let repositoryRows: { delete: Mock; insert: Mock };
  let dataSource: { transaction: Mock };
  let service: GrantRuleService;

  beforeEach(() => {
    repositoryRows = {
      delete: vi.fn().mockResolvedValue({}),
      insert: vi.fn().mockResolvedValue({}),
    };
    manager = { getRepository: vi.fn(() => repositoryRows) };
    dataSource = {
      transaction: vi.fn(
        async (callback: (manager: unknown) => Promise<void>) =>
          callback(manager),
      ),
    };
    repository = {
      find: vi.fn(),
      create: vi.fn((data: unknown) => data),
      delete: vi.fn().mockResolvedValue({}),
    };
    resources = {
      findOne: vi.fn(async ({ where }: { where: { key: string } }) =>
        KNOWN.includes(where.key) ? { id: `id-${where.key}` } : null,
      ),
    };
    service = new GrantRuleService(
      repository as any,
      resources as any,
      dataSource as any,
    );
  });

  it('finds the rules of the given roles and skips the query when there is none', async () => {
    repository.find.mockResolvedValue([{ id: 'g1' }]);

    await expect(service.findByRoleIds(['r1', 'r2'])).resolves.toEqual([
      { id: 'g1' },
    ]);
    expect(repository.find).toHaveBeenCalledWith({
      where: {
        roleId: expect.objectContaining({ _type: 'in', _value: ['r1', 'r2'] }),
      },
    });

    await expect(service.findByRoleIds([])).resolves.toEqual([]);
    expect(repository.find).toHaveBeenCalledTimes(1);
  });

  it('turns rules keyed by permission into rows pointing at the resource', async () => {
    const rows = await service.resolve(
      [
        {
          resourceKey: 'users_read',
          conditions: { ip: { allow: ['10.0.0.0/8'] } },
        },
        { resourceKey: 'users_write', scope: { dept: 'self' } },
      ],
      [
        { id: 'id-users_read', key: 'users_read' },
        { id: 'id-users_write', key: 'users_write' },
      ],
    );
    expect(resources.findOne).not.toHaveBeenCalled();

    expect(rows).toEqual([
      {
        resourceId: 'id-users_read',
        conditions: { ip: { allow: ['10.0.0.0/8'] } },
        scope: null,
      },
      {
        resourceId: 'id-users_write',
        conditions: null,
        scope: { dept: 'self' },
      },
    ]);
  });

  it('refuses a permission that does not exist, that the role does not hold or that is named twice', async () => {
    await expect(
      service.resolve([{ resourceKey: 'ghost' }], []),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: '权限 ghost 不存在' },
    });
    await expect(
      service.resolve(
        [{ resourceKey: 'users_delete' }],
        [{ id: 'id-users_read', key: 'users_read' }],
      ),
    ).rejects.toMatchObject({
      response: {
        message:
          '权限 users_delete 不在该角色的权限列表中，不能为它单独设置规则',
      },
    });
    await expect(
      service.resolve(
        [{ resourceKey: 'users_read' }, { resourceKey: 'users_read' }],
        [{ id: 'id-users_read', key: 'users_read' }],
      ),
    ).rejects.toMatchObject({
      response: { message: '权限 users_read 的规则重复' },
    });
  });

  it('replaces the rules of a role in one transaction', async () => {
    await service.replaceForRole('r1', [
      { resourceId: 'res-1', conditions: null, scope: { dept: 'self' } },
    ] as any);

    expect(repositoryRows.delete).toHaveBeenCalledWith({ roleId: 'r1' });
    expect(repositoryRows.insert).toHaveBeenCalledWith([
      {
        roleId: 'r1',
        resourceId: 'res-1',
        conditions: null,
        scope: { dept: 'self' },
      },
    ]);
  });

  it('drops the rules of a role without inserting anything when the list is empty', async () => {
    await service.replaceForRole('r1', []);

    expect(repositoryRows.delete).toHaveBeenCalledTimes(1);
    expect(repositoryRows.insert).not.toHaveBeenCalled();
  });

  it('only deletes the rules whose permission left the role', async () => {
    repository.find.mockResolvedValue([
      { id: 'g1', resourceId: 'res-1' },
      { id: 'g2', resourceId: 'res-2' },
    ]);

    await service.pruneForRole('r1', ['res-2']);

    expect(repository.find).toHaveBeenCalledWith({
      where: { roleId: 'r1' },
      select: { id: true, resourceId: true },
    });
    expect(repository.delete).toHaveBeenCalledWith(['g1']);

    await service.pruneForRole('r1', ['res-1', 'res-2']);
    expect(repository.delete).toHaveBeenCalledTimes(1);
  });
});
