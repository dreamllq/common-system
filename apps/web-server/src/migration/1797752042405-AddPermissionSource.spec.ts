import { describe, it, expect } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { AddPermissionSource1797752042405 } from './1797752042405-AddPermissionSource';

function createDatabase(columns: string[]) {
  const statements: string[] = [];
  const runner = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.startsWith('SELECT `COLUMN_NAME`')) {
        return columns.map((name) => ({ COLUMN_NAME: name }));
      }
      const alter =
        /^ALTER TABLE `resource` (ADD COLUMN|DROP COLUMN) `(\w+)`/.exec(sql);
      if (alter) {
        if (alter[1] === 'ADD COLUMN') columns.push(alter[2]);
        else columns.splice(columns.indexOf(alter[2]), 1);
      }
      return [];
    },
  };
  return { runner: runner as unknown as QueryRunner, columns, statements };
}

describe('AddPermissionSource1797752042405', () => {
  const migration = new AddPermissionSource1797752042405();

  it('adds the module and source columns once and derives the module of existing keys', async () => {
    const database = createDatabase(['id', 'key', 'name']);

    await migration.up(database.runner);
    await migration.up(database.runner);

    expect(database.columns).toEqual(['id', 'key', 'name', 'module', 'source']);
    expect(
      database.statements.filter((sql) => sql.startsWith('ALTER TABLE')),
    ).toHaveLength(2);
    expect(
      database.statements.filter((sql) =>
        sql.startsWith('UPDATE `resource` SET `module`'),
      ),
    ).toHaveLength(2);
  });

  it('drops both columns on the way down', async () => {
    const database = createDatabase(['id', 'module', 'source']);

    await migration.down(database.runner);

    expect(database.columns).toEqual(['id']);
  });
});
