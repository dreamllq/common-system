import { describe, it, expect } from 'vitest';
import type { QueryRunner } from 'typeorm';
import {
  CONSOLE_SYSTEM_ID,
  CreateIamSystems1797764000000,
} from './1797764000000-CreateIamSystems';

function createDatabase() {
  const statements: { sql: string; params: unknown[] }[] = [];
  const tables: Record<string, string[]> = {
    role: ['id'],
    iam_session: ['id'],
  };
  const constraints = new Set<string>();
  const naming = {
    uniqueConstraintName: (table: string, columns: string[]) =>
      `UQ_${table}_${columns.join('_')}`,
    foreignKeyName: (table: string, columns: string[], referenced: string) =>
      `FK_${table}_${columns.join('_')}_${referenced}`,
  };
  const runner = {
    connection: {
      namingStrategy: naming,
    } as unknown as QueryRunner['connection'],
    async query(sql: string, params: unknown[] = []) {
      statements.push({ sql, params });
      if (sql.includes('`INFORMATION_SCHEMA`.`COLUMNS`')) {
        return tables[params[0] as string].map((COLUMN_NAME) => ({
          COLUMN_NAME,
        }));
      }
      if (sql.includes('`INFORMATION_SCHEMA`.`STATISTICS`')) {
        return [];
      }
      if (sql.includes('`information_schema`.`REFERENTIAL_CONSTRAINTS`')) {
        return constraints.has(params[0] as string)
          ? [{ CONSTRAINT_NAME: params[0] }]
          : [];
      }
      if (sql.startsWith('ALTER TABLE `role` ADD COLUMN'))
        tables.role.push('systemId');
      if (sql.startsWith('ALTER TABLE `role` DROP COLUMN'))
        tables.role.splice(tables.role.indexOf('systemId'), 1);
      if (sql.startsWith('ALTER TABLE `iam_session` ADD COLUMN'))
        tables.iam_session.push('systemCode');
      if (sql.startsWith('ALTER TABLE `iam_session` DROP COLUMN'))
        tables.iam_session.splice(tables.iam_session.indexOf('systemCode'), 1);
      const link = /^ALTER TABLE `(\w+)` ADD CONSTRAINT `(\w+)`/.exec(sql);
      if (link) constraints.add(link[2]);
      const drop = /^ALTER TABLE `(\w+)` DROP FOREIGN KEY `(\w+)`/.exec(sql);
      if (drop) constraints.delete(drop[2]);
      return [];
    },
  };
  return {
    runner: runner as unknown as QueryRunner,
    statements,
    tables,
    constraints,
  };
}

describe('CreateIamSystems1797764000000', () => {
  const migration = new CreateIamSystems1797764000000();

  it('creates the tables, the links and the role column once', async () => {
    const database = createDatabase();

    await migration.up(database.runner);
    await migration.up(database.runner);

    expect(
      database.statements.filter((s) =>
        s.sql.startsWith('CREATE TABLE IF NOT EXISTS `iam_system`'),
      ),
    ).toHaveLength(2);
    expect(
      database.statements.filter((s) =>
        s.sql.startsWith('CREATE TABLE IF NOT EXISTS `iam_account_system`'),
      ),
    ).toHaveLength(2);
    expect(database.tables.role).toEqual(['id', 'systemId']);
    expect(database.tables.iam_session).toEqual(['id', 'systemCode']);
    expect([...database.constraints].sort()).toEqual([
      'FK_iam_account_system_systemId_iam_system',
      'FK_iam_account_system_userId_user',
      'FK_role_systemId_iam_system',
    ]);
    const roleLink = database.statements.find((s) =>
      s.sql.startsWith('ALTER TABLE `role` ADD CONSTRAINT'),
    )!.sql;
    expect(roleLink.endsWith('ON DELETE RESTRICT ON UPDATE NO ACTION')).toBe(
      true,
    );
    expect(
      database.statements.find((s) =>
        s.sql.startsWith(
          'ALTER TABLE `iam_account_system` ADD CONSTRAINT `FK_iam_account_system_userId_user`',
        ),
      )!.sql,
    ).toContain('ON DELETE CASCADE');
  });

  it('seeds the two built in systems and hands every account and role over to them', async () => {
    const database = createDatabase();

    await migration.up(database.runner);

    const seeds = database.statements.filter((s) =>
      s.sql.startsWith('INSERT INTO `iam_system`'),
    );
    expect(seeds.map((s) => s.params)).toEqual([
      [CONSOLE_SYSTEM_ID],
      [expect.stringMatching(/^[0-9a-f-]{36}$/)],
    ]);
    expect(
      database.statements.some((s) =>
        s.sql.includes('UPDATE `role` r SET r.`systemId`'),
      ),
    ).toBe(true);
    const grants = database.statements
      .filter((s) => s.sql.startsWith('INSERT INTO `iam_account_system`'))
      .map((s) => s.sql);
    expect(grants).toHaveLength(2);
    expect(grants[0]).toContain("s.`code` = 'client'");
    expect(grants[0]).not.toContain("u.`kind` = 'staff'");
    expect(grants[1]).toContain("s.`code` = 'console'");
    expect(grants[1]).toContain("u.`kind` = 'staff'");
  });

  it('drops everything it added on the way down', async () => {
    const database = createDatabase();
    await migration.up(database.runner);

    await migration.down(database.runner);
    await migration.down(database.runner);

    expect(database.tables.role).toEqual(['id']);
    expect(database.tables.iam_session).toEqual(['id']);
    expect(database.constraints.size).toBe(0);
    expect(
      database.statements.filter(
        (s) => s.sql === 'DROP TABLE IF EXISTS `iam_system`',
      ),
    ).toHaveLength(2);
    expect(
      database.statements.filter(
        (s) => s.sql === 'DROP TABLE IF EXISTS `iam_account_system`',
      ),
    ).toHaveLength(2);
  });
});
