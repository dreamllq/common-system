import { describe, it, expect, vi } from 'vitest';
import type { Mock } from 'vitest';
import { DataSource } from 'typeorm';
import { RESOURCES, seedResources } from './seed';

type Row = { id: string; key: string; name: string };

function createDataSource(rows: Row[]) {
  const uniqueNames = new Set<string>();
  const repository = {
    find: vi.fn(async () => rows.map(row => ({ ...row }))),
    insert: vi.fn(async (definitions: { key: string; name: string }[]) => {
      for (const definition of definitions) {
        if (uniqueNames.has(definition.name) || rows.some(row => row.key === definition.key)) {
          throw new Error(`Duplicate entry '${definition.name}' for key 'resource.name'`);
        }
        uniqueNames.add(definition.name);
        rows.push({ id: definition.key, ...definition });
      }
    })
  };
  return { dataSource: { getRepository: () => repository } as unknown as DataSource, repository: repository as unknown as { find: Mock; insert: Mock }, rows };
}

describe('seedResources', () => {
  it('inserts every resource into an empty table', async () => {
    const { dataSource, rows } = createDataSource([]);

    await expect(seedResources(dataSource)).resolves.toEqual({ inserted: RESOURCES.length, skipped: [] });
    expect(rows.map(row => row.key)).toEqual(RESOURCES.map(resource => resource.key));
  });

  it('stores each resource as a code declared permission grouped by the prefix of its key', async () => {
    const { dataSource, repository } = createDataSource([]);

    await seedResources(dataSource);

    expect(repository.insert.mock.calls[0][0]).toEqual(
      RESOURCES.map(resource => ({
        ...resource,
        module: resource.key.slice(0, resource.key.indexOf('_')),
        source: 'code'
      }))
    );
  });

  it('does nothing when every key is present', async () => {
    const { dataSource, repository } = createDataSource(RESOURCES.map(resource => ({ id: resource.key, ...resource })));

    await expect(seedResources(dataSource)).resolves.toEqual({ inserted: 0, skipped: [] });
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it('fills in only the keys that are missing after a legacy database was migrated', async () => {
    const { dataSource, rows } = createDataSource([
      { id: '1', key: 'users_read', name: '用户管理-查询' },
      { id: '2', key: 'setting_write', name: '系统设置-创建' }
    ]);

    const result = await seedResources(dataSource);

    expect(result.inserted).toBe(RESOURCES.length - 2);
    expect(new Set(rows.map(row => row.key))).toEqual(new Set(RESOURCES.map(resource => resource.key)));
  });

  it('skips a resource whose name is taken by a row with another key instead of failing', async () => {
    const { dataSource, rows } = createDataSource([{ id: 'legacy', key: 'users-read', name: '用户管理-查询' }]);

    const result = await seedResources(dataSource);

    expect(result.skipped).toEqual(['users_read']);
    expect(rows.some(row => row.key === 'users_read')).toBe(false);
    expect(rows).toHaveLength(RESOURCES.length);
  });
});
