import { FindOperator } from 'typeorm';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { ResourcesService } from 'src/resources/resources.service';
import { Role } from './role.entity';
import { RolesService } from './roles.service';

describe('RolesService', () => {
  let rolesRepository: {
    find: Mock;
    findOne: Mock;
    save: Mock;
    delete: Mock;
    count: Mock;
  };
  let resourcesService: { findByIds: Mock };
  let permissionCache: { invalidateAll: Mock };
  let grantRules: { resolve: Mock; replaceForRole: Mock; pruneForRole: Mock };
  let departmentsService: { assertExist: Mock };
  let systems: { assertUsable: Mock };
  let service: RolesService;

  const stored = (overrides: Record<string, unknown> = {}) => ({
    id: 'r1',
    name: 'editor',
    desc: 'old',
    conditions: null,
    scope: null,
    ...overrides,
  });

  beforeEach(() => {
    rolesRepository = {
      find: vi.fn(),
      findOne: vi.fn(),
      save: vi.fn((arg) => Promise.resolve(arg)),
      delete: vi.fn(),
      count: vi.fn(),
    };
    resourcesService = { findByIds: vi.fn().mockResolvedValue([]) };
    permissionCache = { invalidateAll: vi.fn() };
    grantRules = {
      resolve: vi.fn(async (rules: unknown[]) =>
        rules.map(() => ({ resourceId: 'res-x' })),
      ),
      replaceForRole: vi.fn(),
      pruneForRole: vi.fn(),
    };
    departmentsService = { assertExist: vi.fn() };
    systems = { assertUsable: vi.fn(async (codes: string[]) => [{ code: codes[0] }]) };
    service = new RolesService(
      rolesRepository as any,
      resourcesService as any,
      permissionCache as any,
      grantRules as any,
      departmentsService as any,
      systems as any,
    );
  });

  it('finds roles with their resources and grant rules', async () => {
    rolesRepository.find.mockResolvedValue([{ id: 'r1' }]);

    await expect(service.findAll()).resolves.toEqual([{ id: 'r1' }]);
    expect(rolesRepository.find).toHaveBeenCalledWith({
      relations: { resources: true, rules: { resource: true }, system: true },
    });
  });

  it('creates a role with its resources and creator', async () => {
    resourcesService.findByIds.mockResolvedValue([{ id: 'res-1' }]);

    const role = await service.create(
      { name: 'editor', desc: 'edits content', resourceIds: ['res-1'] },
      'user-1',
    );

    expect(resourcesService.findByIds).toHaveBeenCalledWith(['res-1']);
    expect(role).toBeInstanceOf(Role);
    expect(role).toMatchObject({
      name: 'editor',
      desc: 'edits content',
      conditions: null,
      scope: null,
    });
    expect(role.creator).toMatchObject({ id: 'user-1' });
    expect(role.resources).toEqual([{ id: 'res-1' }]);
    expect(role.rules).toEqual([]);
    expect(grantRules.replaceForRole).not.toHaveBeenCalled();
    expect(permissionCache.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it('stores the access conditions, the data scope and the grant rules of a new role', async () => {
    resourcesService.findByIds.mockResolvedValue([
      { id: 'res-1' },
      { id: 'res-2' },
    ]);
    departmentsService.assertExist.mockResolvedValue(undefined);
    const rules = [
      {
        resourceKey: 'users_read',
        conditions: { ip: { allow: ['10.0.0.0/8'] } },
      },
    ];

    const role = await service.create(
      {
        name: 'operator',
        desc: '',
        resourceIds: ['res-1', 'res-2'],
        conditions: {
          time: {
            windows: [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }],
          },
        },
        scope: { dept: 'custom', deptIds: ['d1', 'd1', 'd2'] },
        rules,
      },
      'user-1',
    );

    expect(departmentsService.assertExist).toHaveBeenCalledWith(['d1', 'd2']);
    expect(role.conditions).toEqual({
      time: {
        windows: [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }],
      },
    });
    expect(role.scope).toEqual({ dept: 'custom', deptIds: ['d1', 'd2'] });
    expect(grantRules.resolve).toHaveBeenCalledWith(rules, [
      { id: 'res-1' },
      { id: 'res-2' },
    ]);
    expect(grantRules.replaceForRole).toHaveBeenCalledWith(role.id, [
      { resourceId: 'res-x' },
    ]);
    expect(role.rules).toEqual([{ resourceId: 'res-x' }]);
  });

  it('refuses a custom data range without departments and one that names unknown departments', async () => {
    await expect(
      service.create(
        {
          name: 'a',
          desc: '',
          resourceIds: [],
          scope: { dept: 'custom', deptIds: [] },
        },
        'u1',
      ),
    ).rejects.toMatchObject({
      response: { message: '自定义数据范围至少选择一个部门' },
    });

    departmentsService.assertExist.mockRejectedValue(
      new Error('部门不存在：d9'),
    );
    await expect(
      service.create(
        {
          name: 'b',
          desc: '',
          resourceIds: [],
          scope: { dept: 'custom', deptIds: ['d9'] },
        },
        'u1',
      ),
    ).rejects.toThrow('部门不存在：d9');

    expect(rolesRepository.save).not.toHaveBeenCalled();
  });

  it('does not create the role when a grant rule is invalid', async () => {
    resourcesService.findByIds.mockResolvedValue([{ id: 'res-1' }]);
    grantRules.resolve.mockRejectedValue(
      new Error(
        '权限 users_delete 不在该角色的权限列表中，不能为它单独设置规则',
      ),
    );

    await expect(
      service.create(
        {
          name: 'x',
          desc: '',
          resourceIds: ['res-1'],
          rules: [{ resourceKey: 'users_delete' }],
        },
        'u1',
      ),
    ).rejects.toThrow('不能为它单独设置规则');

    expect(rolesRepository.save).not.toHaveBeenCalled();
    expect(grantRules.replaceForRole).not.toHaveBeenCalled();
  });

  it('updates the description and resources of a role', async () => {
    rolesRepository.findOne.mockResolvedValue(stored());
    resourcesService.findByIds.mockResolvedValue([{ id: 'res-2' }]);

    await service.update('r1', { desc: 'new', resourceIds: ['res-2'] });

    expect(rolesRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'r1' },
      relations: { resources: true },
    });
    expect(rolesRepository.save.mock.calls[0][0]).toMatchObject({
      name: 'editor',
      desc: 'new',
      resources: [{ id: 'res-2' }],
      conditions: null,
      scope: null,
    });
    expect(grantRules.pruneForRole).toHaveBeenCalledWith('r1', ['res-2']);
    expect(grantRules.replaceForRole).not.toHaveBeenCalled();
    expect(permissionCache.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it('leaves conditions, scope and grant rules alone when an update does not mention them', async () => {
    const conditions = { ip: { allow: ['10.0.0.0/8'] } };
    const scope = { dept: 'self' };
    rolesRepository.findOne.mockResolvedValue(stored({ conditions, scope }));
    resourcesService.findByIds.mockResolvedValue([{ id: 'res-2' }]);

    await service.update('r1', { desc: 'same', resourceIds: ['res-2'] });

    expect(rolesRepository.save.mock.calls[0][0]).toMatchObject({
      conditions,
      scope,
    });
  });

  it('replaces conditions and scope when the update mentions them and clears them with null', async () => {
    rolesRepository.findOne.mockResolvedValue(
      stored({
        conditions: { ip: { allow: ['10.0.0.0/8'] } },
        scope: { dept: 'self' },
      }),
    );
    resourcesService.findByIds.mockResolvedValue([{ id: 'res-2' }]);

    await service.update('r1', {
      desc: 'd',
      resourceIds: ['res-2'],
      conditions: null,
      scope: null,
    });

    expect(rolesRepository.save.mock.calls[0][0]).toMatchObject({
      conditions: null,
      scope: null,
    });
  });

  it('swaps the grant rules of a role as a whole', async () => {
    rolesRepository.findOne.mockResolvedValue(stored());
    resourcesService.findByIds.mockResolvedValue([{ id: 'res-2' }]);
    const rules = [{ resourceKey: 'users_read', scope: { dept: 'dept' } }];

    await service.update('r1', { desc: 'd', resourceIds: ['res-2'], rules });

    expect(grantRules.resolve).toHaveBeenCalledWith(rules, [{ id: 'res-2' }]);
    expect(grantRules.replaceForRole).toHaveBeenCalledWith('r1', [
      { resourceId: 'res-x' },
    ]);
    expect(grantRules.pruneForRole).not.toHaveBeenCalled();
  });

  it('answers an unknown role with a 400 instead of crashing', async () => {
    rolesRepository.findOne.mockResolvedValue(null);

    const error = await service
      .update('missing', { desc: 'x', resourceIds: [] })
      .catch((e) => e);

    expect(error.getStatus()).toBe(400);
    expect(rolesRepository.save).not.toHaveBeenCalled();
  });

  it('looks up roles by ids and tolerates a missing list', async () => {
    rolesRepository.find.mockResolvedValue([]);

    await service.findByIds(['r1', 'r2']);
    await service.findByIds(undefined);

    const first = rolesRepository.find.mock.calls[0][0].where.id;
    const second = rolesRepository.find.mock.calls[1][0].where.id;
    expect(first).toBeInstanceOf(FindOperator);
    expect(first).toMatchObject({ _type: 'in', _value: ['r1', 'r2'] });
    expect(second).toMatchObject({ _type: 'in', _value: [] });
  });

  it('paginates roles by a partial name match', async () => {
    rolesRepository.find.mockResolvedValue([{ id: 'r1' }]);
    rolesRepository.count.mockResolvedValue(1);

    await expect(
      service.paginate({ pageNo: 2, pageSize: 5 }, { name: 'ed' }),
    ).resolves.toEqual({
      list: [{ id: 'r1' }],
      count: 1,
    });

    const query = rolesRepository.find.mock.calls[0][0];
    expect(query.where.name).toMatchObject({ _type: 'like', _value: '%ed%' });
    expect(query.skip).toBe(5);
    expect(query.take).toBe(5);
    expect(rolesRepository.count).toHaveBeenCalledWith({
      where: { name: query.where.name },
    });
    expect(permissionCache.invalidateAll).not.toHaveBeenCalled();
  });

  it('deletes a role by id', async () => {
    rolesRepository.delete.mockResolvedValue({ affected: 1 });

    await expect(service.remove('r1')).resolves.toEqual({ affected: 1 });
    expect(rolesRepository.delete).toHaveBeenCalledWith('r1');
    expect(permissionCache.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it('does not report a successful delete when the database fails', async () => {
    rolesRepository.delete.mockRejectedValue(new Error('db down'));

    await expect(service.remove('r1')).rejects.toThrow('db down');
    expect(permissionCache.invalidateAll).not.toHaveBeenCalled();
  });
});
