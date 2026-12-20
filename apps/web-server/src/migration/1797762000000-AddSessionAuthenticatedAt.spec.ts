import { describe, it, expect } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { AddSessionAuthenticatedAt1797762000000 } from './1797762000000-AddSessionAuthenticatedAt';

function createDatabase(columns: string[]) {
  const statements: string[] = [];
  const runner = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.startsWith('SELECT `COLUMN_NAME`')) {
        return columns.map((COLUMN_NAME) => ({ COLUMN_NAME }));
      }
      if (sql.startsWith('ALTER TABLE `iam_session` ADD COLUMN')) {
        columns.push('authenticatedAt');
      }
      if (sql.startsWith('ALTER TABLE `iam_session` DROP COLUMN')) {
        columns.splice(columns.indexOf('authenticatedAt'), 1);
      }
      return [];
    },
  };
  return { runner: runner as unknown as QueryRunner, columns, statements };
}

describe('AddSessionAuthenticatedAt1797762000000', () => {
  const migration = new AddSessionAuthenticatedAt1797762000000();

  it('adds the column once and leaves earlier sessions without a verification time', async () => {
    const database = createDatabase(['id', 'userId']);

    await migration.up(database.runner);
    await migration.up(database.runner);

    expect(database.columns).toEqual(['id', 'userId', 'authenticatedAt']);
    expect(
      database.statements.filter((sql) => sql.startsWith('ALTER TABLE')),
    ).toHaveLength(1);
  });

  it('drops the column on the way down', async () => {
    const database = createDatabase(['id', 'authenticatedAt']);

    await migration.down(database.runner);
    await migration.down(database.runner);

    expect(database.columns).toEqual(['id']);
  });
});
