import { describe, it, expect } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { RenameLegacyResourceKeys1797704479586 } from './1797704479586-RenameLegacyResourceKeys';

type Binding = [roleId: string, resourceId: string];

function createDatabase(resources: { id: string; key: string }[], bindings: Binding[] = []) {
  const state = { resources: resources.map(resource => ({ ...resource })), bindings: bindings.map(binding => [...binding] as Binding) };
  const runner = {
    async query(sql: string, params: string[] = []) {
      const [first, second] = params;
      if (sql.startsWith('SELECT `id` FROM `resource` WHERE `key` = ? AND')) {
        return state.resources.filter(resource => resource.key === first && resource.id !== second).map(resource => ({ id: resource.id }));
      }
      if (sql.startsWith('SELECT `id` FROM `resource` WHERE `key` = ?')) {
        return state.resources.filter(resource => resource.key === first).map(resource => ({ id: resource.id }));
      }
      if (sql.startsWith('UPDATE `resource` SET `key` = ? WHERE `id` = ?')) {
        state.resources.find(resource => resource.id === second)!.key = first;
        return [];
      }
      if (sql.startsWith('UPDATE `resource` SET `key` = ? WHERE `key` = ?')) {
        state.resources.filter(resource => resource.key === second).forEach(resource => (resource.key = first));
        return [];
      }
      if (sql.startsWith('INSERT IGNORE INTO `role_resources_resource`')) {
        for (const [roleId] of state.bindings.filter(binding => binding[1] === second)) {
          if (!state.bindings.some(binding => binding[0] === roleId && binding[1] === first)) {
            state.bindings.push([roleId, first]);
          }
        }
        return [];
      }
      if (sql.startsWith('DELETE FROM `role_resources_resource` WHERE `resourceId` = ?')) {
        state.bindings = state.bindings.filter(binding => binding[1] !== first);
        return [];
      }
      if (sql.startsWith('DELETE FROM `resource` WHERE `id` = ?')) {
        state.resources = state.resources.filter(resource => resource.id !== first);
        return [];
      }
      throw new Error(`unexpected statement: ${sql}`);
    }
  };
  const keysAreUnique = () => new Set(state.resources.map(resource => resource.key)).size === state.resources.length;
  return { runner: runner as unknown as QueryRunner, state, keysAreUnique };
}

const LEGACY_DATABASE = createDatabase(
  [
    { id: 'users-read', key: 'users-read' },
    { id: 'setting-read', key: 'setting-read' },
    { id: 'setting-create', key: 'setting-create' },
    { id: 'setting-update', key: 'setting-update' },
    { id: 'setting-delete', key: 'setting-delete' },
    { id: 'roles-read', key: 'roles-read' },
    { id: 'junk', key: '暗示法' }
  ],
  [
    ['admin', 'users-read'],
    ['admin', 'setting-read'],
    ['admin', 'setting-create'],
    ['admin', 'setting-update'],
    ['admin', 'setting-delete'],
    ['admin', 'roles-read']
  ]
);

describe('RenameLegacyResourceKeys1797704479586', () => {
  const migration = new RenameLegacyResourceKeys1797704479586();

  it('renames legacy keys in place so that role bindings survive', async () => {
    const database = createDatabase(LEGACY_DATABASE.state.resources, LEGACY_DATABASE.state.bindings);

    await migration.up(database.runner);

    expect(database.keysAreUnique()).toBe(true);
    expect(database.state.resources).toEqual([
      { id: 'users-read', key: 'users_read' },
      { id: 'setting-read', key: 'setting_read' },
      { id: 'setting-create', key: 'setting_write' },
      { id: 'roles-read', key: 'roles_read' },
      { id: 'junk', key: '暗示法' }
    ]);
    expect(database.state.bindings).toEqual([
      ['admin', 'users-read'],
      ['admin', 'setting-read'],
      ['admin', 'setting-create'],
      ['admin', 'roles-read']
    ]);
  });

  it('collapses the bindings of merged rows into a single one', async () => {
    const database = createDatabase(LEGACY_DATABASE.state.resources, LEGACY_DATABASE.state.bindings);

    await migration.up(database.runner);

    const writeBindings = database.state.bindings.filter(binding => binding[1] === 'setting-create');
    expect(new Set(writeBindings.map(binding => binding[0]))).toEqual(new Set(['admin']));
  });

  it('leaves a database that never used legacy keys untouched', async () => {
    const database = createDatabase([
      { id: 'a', key: 'users_read' },
      { id: 'b', key: 'setting_write' }
    ]);

    await migration.up(database.runner);

    expect(database.state.resources).toEqual([
      { id: 'a', key: 'users_read' },
      { id: 'b', key: 'setting_write' }
    ]);
  });

  it('moves the bindings to an already seeded row and drops the legacy twin', async () => {
    const database = createDatabase(
      [
        { id: 'legacy', key: 'users-read' },
        { id: 'seeded', key: 'users_read' }
      ],
      [['editor', 'legacy'], ['editor', 'seeded']]
    );

    await migration.up(database.runner);

    expect(database.state.resources).toEqual([{ id: 'seeded', key: 'users_read' }]);
    expect(database.state.bindings).toEqual([['editor', 'seeded']]);
  });

  it('restores the one to one keys on the way down and keeps the merged rows as a single read key', async () => {
    const database = createDatabase([
      { id: 'a', key: 'users_read' },
      { id: 'b', key: 'setting_read' },
      { id: 'c', key: 'setting_write' }
    ]);

    await migration.down(database.runner);

    expect(database.state.resources).toEqual([
      { id: 'a', key: 'users-read' },
      { id: 'b', key: 'setting-read' },
      { id: 'c', key: 'setting_write' }
    ]);
  });
});
