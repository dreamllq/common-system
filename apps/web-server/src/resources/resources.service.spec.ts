import { FindOperator } from 'typeorm';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { ResourcesService } from './resources.service';

describe('ResourcesService', () => {
  let resourceRepository: {
    find: Mock;
    findOneBy: Mock;
    insert: Mock;
    delete: Mock;
    update: Mock;
    count: Mock;
  };
  let permissionCache: { invalidateAll: Mock };
  let service: ResourcesService;

  beforeEach(() => {
    resourceRepository = {
      find: vi.fn(),
      findOneBy: vi.fn(),
      insert: vi.fn(),
      delete: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    };
    permissionCache = { invalidateAll: vi.fn() };
    service = new ResourcesService(
      resourceRepository as any,
      permissionCache as any,
    );
  });

  it('lists every resource without touching the cache', async () => {
    resourceRepository.find.mockResolvedValue([
      { id: 'res-1', key: 'users_read' },
    ]);

    await expect(service.findAll()).resolves.toEqual([
      { id: 'res-1', key: 'users_read' },
    ]);
    expect(permissionCache.invalidateAll).not.toHaveBeenCalled();
  });

  it('inserts a new resource without invalidating existing grants', async () => {
    resourceRepository.insert.mockResolvedValue({
      identifiers: [{ id: 'res-1' }],
    });

    await expect(
      service.create({ key: 'reports_read', name: '报表', desc: '报表查看' }),
    ).resolves.toEqual({ identifiers: [{ id: 'res-1' }] });
    expect(resourceRepository.insert).toHaveBeenCalledWith({
      key: 'reports_read',
      name: '报表',
      desc: '报表查看',
      module: 'reports',
    });
    expect(permissionCache.invalidateAll).not.toHaveBeenCalled();
  });

  it('invalidates the permission cache when a resource is updated', async () => {
    resourceRepository.update.mockResolvedValue({ affected: 1 });

    await expect(
      service.update('res-1', { key: 'users_read', desc: '用户查看' }),
    ).resolves.toEqual({ affected: 1 });
    expect(resourceRepository.update).toHaveBeenCalledWith(
      { id: 'res-1' },
      { key: 'users_read', desc: '用户查看', module: 'users' },
    );
    expect(permissionCache.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it('invalidates the permission cache when a resource is partially updated', async () => {
    resourceRepository.update.mockResolvedValue({ affected: 1 });

    await service.updatePartial('res-1', { desc: '用户管理' });

    expect(resourceRepository.update).toHaveBeenCalledWith(
      { id: 'res-1' },
      { desc: '用户管理' },
    );
    expect(permissionCache.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it('moves a resource to the module of its new key', async () => {
    resourceRepository.update.mockResolvedValue({ affected: 1 });

    await service.updatePartial('res-1', { key: 'billing_export' });

    expect(resourceRepository.update).toHaveBeenCalledWith(
      { id: 'res-1' },
      { key: 'billing_export', module: 'billing' },
    );
  });

  it('stores no module for a key without a prefix', async () => {
    resourceRepository.insert.mockResolvedValue({
      identifiers: [{ id: 'res-1' }],
    });

    await service.create({ key: 'everything', name: '全部', desc: '' });

    expect(resourceRepository.insert).toHaveBeenCalledWith({
      key: 'everything',
      name: '全部',
      desc: '',
      module: null,
    });
  });

  it('invalidates the permission cache after a resource is removed', async () => {
    resourceRepository.delete.mockResolvedValue({ affected: 1 });

    await expect(service.remove('res-1')).resolves.toEqual({ affected: 1 });
    expect(resourceRepository.delete).toHaveBeenCalledWith('res-1');
    expect(permissionCache.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it('does not invalidate the cache when the delete fails', async () => {
    resourceRepository.delete.mockRejectedValue(new Error('db down'));

    await expect(service.remove('res-1')).rejects.toThrow('db down');
    expect(permissionCache.invalidateAll).not.toHaveBeenCalled();
  });

  describe('code declared permissions', () => {
    it('refuses to delete a permission that is declared in code', async () => {
      resourceRepository.findOneBy.mockResolvedValue({
        id: 'res-1',
        key: 'users_read',
        source: 'code',
      });

      const error = await service.remove('res-1').catch((e) => e);

      expect(error.getStatus()).toBe(400);
      expect(error.getResponse()).toMatchObject({
        message: '代码声明的权限不能删除',
      });
      expect(resourceRepository.delete).not.toHaveBeenCalled();
      expect(permissionCache.invalidateAll).not.toHaveBeenCalled();
    });

    it('deletes a permission that was added by hand', async () => {
      resourceRepository.findOneBy.mockResolvedValue({
        id: 'res-1',
        key: 'custom_tool',
        source: 'manual',
      });
      resourceRepository.delete.mockResolvedValue({ affected: 1 });

      await expect(service.remove('res-1')).resolves.toEqual({ affected: 1 });
      expect(permissionCache.invalidateAll).toHaveBeenCalledTimes(1);
    });

    it('refuses to change the key of a permission that is declared in code', async () => {
      resourceRepository.findOneBy.mockResolvedValue({
        id: 'res-1',
        key: 'users_read',
        source: 'code',
      });

      const error = await service
        .update('res-1', { key: 'members_read', desc: '' })
        .catch((e) => e);

      expect(error.getStatus()).toBe(400);
      expect(error.getResponse()).toMatchObject({
        message: '代码声明的权限不能修改 key',
      });
      expect(resourceRepository.update).not.toHaveBeenCalled();
      expect(permissionCache.invalidateAll).not.toHaveBeenCalled();
    });

    it('refuses a partial update that renames a code declared key', async () => {
      resourceRepository.findOneBy.mockResolvedValue({
        id: 'res-1',
        key: 'users_read',
        source: 'code',
      });

      await expect(
        service.updatePartial('res-1', { key: 'members_read' }),
      ).rejects.toThrow('代码声明的权限不能修改 key');
    });

    it('still allows the description and the unchanged key of a code declared permission', async () => {
      resourceRepository.findOneBy.mockResolvedValue({
        id: 'res-1',
        key: 'users_read',
        source: 'code',
      });
      resourceRepository.update.mockResolvedValue({ affected: 1 });

      await expect(
        service.update('res-1', { key: 'users_read', desc: '用户查看' }),
      ).resolves.toEqual({ affected: 1 });
      await service.updatePartial('res-1', { desc: '查看用户' });

      expect(resourceRepository.update).toHaveBeenCalledTimes(2);
    });

    it('allows renaming the key of a permission that was added by hand', async () => {
      resourceRepository.findOneBy.mockResolvedValue({
        id: 'res-1',
        key: 'custom-tool',
        source: 'manual',
      });
      resourceRepository.update.mockResolvedValue({ affected: 1 });

      await service.updatePartial('res-1', { key: 'custom_tool' });

      expect(resourceRepository.update).toHaveBeenCalledWith(
        { id: 'res-1' },
        { key: 'custom_tool', module: 'custom' },
      );
    });
  });

  it('looks up resources by ids and tolerates a missing list', async () => {
    resourceRepository.find.mockResolvedValue([]);

    await service.findByIds(['res-1']);
    await service.findByIds(undefined);

    const first = resourceRepository.find.mock.calls[0][0].where.id;
    const second = resourceRepository.find.mock.calls[1][0].where.id;
    expect(first).toBeInstanceOf(FindOperator);
    expect(first).toMatchObject({ _type: 'in', _value: ['res-1'] });
    expect(second).toMatchObject({ _type: 'in', _value: [] });
  });

  it('paginates resources by a partial name match', async () => {
    resourceRepository.find.mockResolvedValue([{ id: 'res-1' }]);
    resourceRepository.count.mockResolvedValue(1);

    await expect(
      service.paginate({ pageNo: 2, pageSize: 5 }, { name: '用户' }),
    ).resolves.toEqual({
      list: [{ id: 'res-1' }],
      count: 1,
    });

    const query = resourceRepository.find.mock.calls[0][0];
    expect(query.where.name).toMatchObject({ _type: 'like', _value: '%用户%' });
    expect(query.skip).toBe(5);
    expect(query.take).toBe(5);
    expect(query.order).toEqual({ createDate: 'DESC' });
  });
});
