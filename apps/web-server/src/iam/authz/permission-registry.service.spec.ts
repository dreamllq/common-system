import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { PermissionRegistryService } from './permission-registry.service';

type Row = {
  key: string;
  name: string;
  module: string | null;
  source?: string;
};

const inValues = (criterion: { key: any }): string[] => criterion.key._value;

describe('PermissionRegistryService', () => {
  let rows: Row[];
  let repository: { find: Mock; insert: Mock; update: Mock };
  let inventory: { declaredPermissions: Mock };
  let service: PermissionRegistryService;

  beforeEach(() => {
    rows = [];
    repository = {
      find: vi.fn(async () => rows.map((row) => ({ ...row }))),
      insert: vi.fn(async (definitions: Row[]) => {
        for (const definition of definitions) {
          if (
            rows.some(
              (row) =>
                row.key === definition.key || row.name === definition.name,
            )
          ) {
            throw new Error('Duplicate entry');
          }
          rows.push({ ...definition });
        }
      }),
      update: vi.fn(async (criterion: { key: any }, patch: Partial<Row>) => {
        const keys =
          typeof criterion.key === 'string'
            ? [criterion.key]
            : inValues(criterion);
        rows = rows.map((row) =>
          keys.includes(row.key) ? { ...row, ...patch } : row,
        );
      }),
    };
    inventory = { declaredPermissions: vi.fn() };
    service = new PermissionRegistryService(
      inventory as any,
      repository as any,
    );
  });

  describe('synchronize', () => {
    const row = (key: string) =>
      repository.insert.mock.calls[0][0].find(
        (entry: { key: string }) => entry.key === key,
      );

    it('registers declared keys that are unknown with their catalogue name, module and source', async () => {
      inventory.declaredPermissions.mockReturnValue([
        'audit_read',
        'users_read',
      ]);
      rows = [{ key: 'users_read', name: '用户管理-查询', module: 'users' }];

      await expect(service.synchronize()).resolves.toEqual({
        declared: 3,
        added: 2,
        stale: 0,
      });

      expect(repository.insert).toHaveBeenCalledTimes(1);
      expect(row('audit_read')).toEqual({
        key: 'audit_read',
        name: '安全审计-查询',
        desc: '由代码中的权限声明自动登记',
        module: 'audit',
        source: 'code',
      });
    });

    it('always registers the permissions that guard sensitive fields, although no route declares them', async () => {
      inventory.declaredPermissions.mockReturnValue([]);

      await expect(service.synchronize()).resolves.toEqual({
        declared: 1,
        added: 1,
        stale: 0,
      });

      expect(row('sensitive_mobile')).toMatchObject({
        key: 'sensitive_mobile',
        name: '敏感字段-手机号明文',
        module: 'sensitive',
        source: 'code',
        desc: '由代码中的权限声明自动登记',
      });
    });

    it('falls back to the key as name for a key the catalogue does not know', async () => {
      inventory.declaredPermissions.mockReturnValue(['things_write']);

      await service.synchronize();

      expect(row('things_write')).toMatchObject({
        key: 'things_write',
        name: 'things_write',
        module: 'things',
      });
    });

    it('keeps the key as name when the catalogue name is taken by a row with another key', async () => {
      inventory.declaredPermissions.mockReturnValue(['audit_read']);
      rows = [{ key: 'legacy-audit', name: '安全审计-查询', module: null }];

      await expect(service.synchronize()).resolves.toEqual({
        declared: 2,
        added: 2,
        stale: 0,
      });

      expect(row('audit_read')).toMatchObject({
        key: 'audit_read',
        name: 'audit_read',
      });
    });

    it('does not insert anything when every declared key already exists', async () => {
      inventory.declaredPermissions.mockReturnValue(['users_read']);
      rows = [
        { key: 'users_read', name: '用户管理-查询', module: 'users' },
        {
          key: 'sensitive_mobile',
          name: '敏感字段-手机号明文',
          module: 'sensitive',
          source: 'code',
        },
      ];

      await expect(service.synchronize()).resolves.toEqual({
        declared: 2,
        added: 0,
        stale: 0,
      });

      expect(repository.insert).not.toHaveBeenCalled();
    });

    it('marks only declared keys as coming from code', async () => {
      inventory.declaredPermissions.mockReturnValue([
        'users_read',
        'roles_read',
      ]);
      rows = [
        {
          key: 'users_read',
          name: '用户管理-查询',
          module: 'users',
          source: 'manual',
        },
        {
          key: 'roles_read',
          name: '角色管理-查询',
          module: 'roles',
          source: 'manual',
        },
        {
          key: 'custom_tool',
          name: '自定义工具',
          module: 'custom',
          source: 'manual',
        },
        {
          key: 'sensitive_mobile',
          name: '敏感字段-手机号明文',
          module: 'sensitive',
          source: 'code',
        },
      ];

      await service.synchronize();

      expect(repository.update.mock.calls[0][0].key).toMatchObject({
        _type: 'in',
        _value: ['roles_read', 'sensitive_mobile', 'users_read'],
      });
      expect(repository.update.mock.calls[0][1]).toEqual({ source: 'code' });
      expect(rows.map((entry) => entry.source)).toEqual([
        'code',
        'code',
        'manual',
        'code',
      ]);
    });

    it('groups declared keys that were stored before modules existed', async () => {
      inventory.declaredPermissions.mockReturnValue([
        'users_read',
        'roles_read',
      ]);
      rows = [
        { key: 'users_read', name: '用户管理-查询', module: null },
        { key: 'roles_read', name: '角色管理-查询', module: 'roles' },
        {
          key: 'sensitive_mobile',
          name: '敏感字段-手机号明文',
          module: 'sensitive',
          source: 'code',
        },
      ];

      await service.synchronize();

      expect(repository.update).toHaveBeenCalledWith(
        { key: 'users_read' },
        { module: 'users' },
      );
      expect(repository.update).not.toHaveBeenCalledWith(
        { key: 'roles_read' },
        expect.anything(),
      );
      expect(rows[0].module).toBe('users');
    });

    it('hands permissions that are no longer declared in code back to the administrator', async () => {
      inventory.declaredPermissions.mockReturnValue(['users_read']);
      rows = [
        {
          key: 'users_read',
          name: '用户管理-查询',
          module: 'users',
          source: 'code',
        },
        {
          key: 'legacy_write',
          name: '旧接口-修改',
          module: 'legacy',
          source: 'code',
        },
        {
          key: 'custom_tool',
          name: '自定义工具',
          module: 'custom',
          source: 'manual',
        },
        {
          key: 'sensitive_mobile',
          name: '敏感字段-手机号明文',
          module: 'sensitive',
          source: 'code',
        },
      ];

      await expect(service.synchronize()).resolves.toEqual({
        declared: 2,
        added: 0,
        stale: 1,
      });

      const handover =
        repository.update.mock.calls[repository.update.mock.calls.length - 1];
      expect(handover[0].key).toMatchObject({
        _type: 'in',
        _value: ['legacy_write'],
      });
      expect(handover[1]).toEqual({ source: 'manual' });
      expect(rows.map((entry) => entry.source)).toEqual([
        'code',
        'manual',
        'manual',
        'code',
      ]);
    });

    it('leaves a table that already knows every key untouched apart from marking the declared ones', async () => {
      inventory.declaredPermissions.mockReturnValue([]);
      rows = [
        {
          key: 'sensitive_mobile',
          name: '敏感字段-手机号明文',
          module: 'sensitive',
          source: 'code',
        },
      ];

      await expect(service.synchronize()).resolves.toEqual({
        declared: 1,
        added: 0,
        stale: 0,
      });

      expect(repository.insert).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith(
        {
          key: expect.objectContaining({
            _type: 'in',
            _value: ['sensitive_mobile'],
          }),
        },
        { source: 'code' },
      );
    });
  });

  describe('onApplicationBootstrap', () => {
    it('reports how many keys were added', async () => {
      vi.spyOn(service, 'synchronize').mockResolvedValue({
        declared: 3,
        added: 1,
        stale: 0,
      });
      const log = vi
        .spyOn(service['logger'], 'log')
        .mockImplementation(() => undefined);

      await service.onApplicationBootstrap();

      expect(log).toHaveBeenCalledWith(
        expect.stringContaining(
          '3 permission keys declared in code, 1 added, 0 no longer declared',
        ),
      );
    });

    it('stays quiet when nothing is declared', async () => {
      vi.spyOn(service, 'synchronize').mockResolvedValue({
        declared: 0,
        added: 0,
        stale: 0,
      });
      const log = vi
        .spyOn(service['logger'], 'log')
        .mockImplementation(() => undefined);

      await service.onApplicationBootstrap();

      expect(log).not.toHaveBeenCalled();
    });

    it('does not prevent startup when the database is unavailable', async () => {
      vi.spyOn(service, 'synchronize').mockRejectedValue(new Error('db down'));
      const error = vi
        .spyOn(service['logger'], 'error')
        .mockImplementation(() => undefined);

      await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();

      expect(error).toHaveBeenCalledWith(expect.stringContaining('db down'));
    });
  });

  it('lists the catalogue ordered by key', async () => {
    repository.find.mockResolvedValue([{ key: 'a_read' }, { key: 'b_read' }]);

    await expect(service.catalogue()).resolves.toEqual([
      { key: 'a_read' },
      { key: 'b_read' },
    ]);
    expect(repository.find).toHaveBeenCalledWith({ order: { key: 'ASC' } });
  });
});
