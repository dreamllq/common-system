import { describe, it, expect } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { CreateDepartmentAndAccountKind1797755086000 } from './1797755086000-CreateDepartmentAndAccountKind';

function createDatabase(tables: Record<string, string[]>) {
  const statements: string[] = [];
  const indexes = new Set<string>();
  const constraints = new Set<string>();
  const naming = {
    indexName: (table: string, columns: string[]) =>
      `IDX_${table}_${columns.join('_')}`,
    foreignKeyName: (table: string, columns: string[], referenced: string) =>
      `FK_${table}_${columns.join('_')}_${referenced}`,
  };
  const runner = {
    connection: {
      namingStrategy: naming,
    } as unknown as QueryRunner['connection'],
    async query(sql: string, params: unknown[] = []) {
      statements.push(sql);
      if (sql.includes('`INFORMATION_SCHEMA`.`COLUMNS`')) {
        return (tables[params[0] as string] ?? []).map((COLUMN_NAME) => ({
          COLUMN_NAME,
        }));
      }
      if (sql.includes('`INFORMATION_SCHEMA`.`STATISTICS`')) {
        return indexes.has(params[1] as string)
          ? [{ INDEX_NAME: params[1] }]
          : [];
      }
      if (sql.includes('`information_schema`.`REFERENTIAL_CONSTRAINTS`')) {
        return constraints.has(params[0] as string)
          ? [{ CONSTRAINT_NAME: params[0] }]
          : [];
      }
      const alter =
        /^ALTER TABLE `(\w+)` (ADD COLUMN|DROP COLUMN|ADD INDEX|DROP INDEX|ADD CONSTRAINT|DROP FOREIGN KEY) `(\w+)`/.exec(
          sql,
        );
      if (alter) {
        const name = alter[3];
        if (alter[2] === 'ADD COLUMN') tables[alter[1]].push(name);
        if (alter[2] === 'DROP COLUMN')
          tables[alter[1]].splice(tables[alter[1]].indexOf(name), 1);
        if (alter[2] === 'ADD INDEX') indexes.add(name);
        if (alter[2] === 'DROP INDEX') indexes.delete(name);
        if (alter[2] === 'ADD CONSTRAINT') constraints.add(name);
        if (alter[2] === 'DROP FOREIGN KEY') constraints.delete(name);
      }
      return [];
    },
  };
  return {
    runner: runner as unknown as QueryRunner,
    tables,
    statements,
    indexes,
    constraints,
  };
}

describe('CreateDepartmentAndAccountKind1797755086000', () => {
  const migration = new CreateDepartmentAndAccountKind1797755086000();

  it('creates the department table and the account columns once, then tells existing staff apart', async () => {
    const database = createDatabase({
      user: ['id', 'username', 'isSuper'],
      iam_session: ['id', 'userId'],
    });

    await migration.up(database.runner);
    await migration.up(database.runner);

    expect(
      database.statements.filter((sql) =>
        sql.startsWith('CREATE TABLE IF NOT EXISTS `department`'),
      ),
    ).toHaveLength(2);
    expect(database.tables.user).toEqual([
      'id',
      'username',
      'isSuper',
      'kind',
      'deptId',
      'mustChangePassword',
    ]);
    expect(database.tables.iam_session).toEqual([
      'id',
      'userId',
      'mustChangePassword',
    ]);
    expect(
      database.statements.filter((sql) =>
        sql.startsWith('ALTER TABLE `user` ADD COLUMN'),
      ),
    ).toHaveLength(3);
    expect(
      database.statements.filter((sql) =>
        sql.startsWith("UPDATE `user` u SET u.`kind` = 'staff'"),
      ),
    ).toHaveLength(2);
    expect([...database.indexes].sort()).toEqual([
      'IDX_department_parentId',
      'IDX_user_deptId',
    ]);
    expect([...database.constraints].sort()).toEqual([
      'FK_department_parentId_department',
      'FK_user_deptId_department',
    ]);
  });

  it('links the department of a user with a foreign key that blocks deleting a department in use', async () => {
    const database = createDatabase({ user: ['id'], iam_session: ['id'] });

    await migration.up(database.runner);

    expect(
      database.statements.some((sql) =>
        /^ALTER TABLE `user` ADD CONSTRAINT `FK_user_deptId_department` FOREIGN KEY \(`deptId`\) REFERENCES `department`\(`id`\)/.test(
          sql,
        ),
      ),
    ).toBe(true);
  });

  it('marks an existing account as staff with the rule the sessions used so far', async () => {
    const database = createDatabase({ user: ['id'], iam_session: ['id'] });

    await migration.up(database.runner);

    const backfill = database.statements.find((sql) =>
      sql.startsWith('UPDATE `user` u SET u.`kind`'),
    )!;
    expect(backfill).toContain('u.`isSuper` = 1');
    expect(backfill).toContain('u.`username` IS NOT NULL');
    expect(backfill).toContain(
      'EXISTS (SELECT 1 FROM `user_roles_role` r WHERE r.`userId` = u.`id`)',
    );
  });

  it('drops everything it added on the way down', async () => {
    const database = createDatabase({
      user: ['id', 'kind', 'deptId', 'mustChangePassword'],
      iam_session: ['id', 'mustChangePassword'],
    });
    await migration.up(database.runner);

    await migration.down(database.runner);
    await migration.down(database.runner);

    expect(database.tables.user).toEqual(['id']);
    expect(database.tables.iam_session).toEqual(['id']);
    expect(database.indexes.size).toBe(0);
    expect(database.constraints.size).toBe(0);
    expect(
      database.statements.filter(
        (sql) => sql === 'DROP TABLE IF EXISTS `department`',
      ),
    ).toHaveLength(2);
  });
});
