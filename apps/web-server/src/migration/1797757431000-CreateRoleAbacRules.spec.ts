import { describe, it, expect } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { CreateRoleAbacRules1797757431000 } from './1797757431000-CreateRoleAbacRules';

function createDatabase(tables: Record<string, string[]>) {
  const statements: string[] = [];
  const constraints = new Set<string>();
  const naming = {
    indexName: (table: string, columns: string[]) =>
      `IDX_${table}_${columns.join('_')}`,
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
      statements.push(sql);
      if (sql.includes('`INFORMATION_SCHEMA`.`COLUMNS`')) {
        return (tables[params[0] as string] ?? []).map((COLUMN_NAME) => ({
          COLUMN_NAME,
        }));
      }
      if (sql.includes('`information_schema`.`REFERENTIAL_CONSTRAINTS`')) {
        return constraints.has(params[0] as string)
          ? [{ CONSTRAINT_NAME: params[0] }]
          : [];
      }
      const alter =
        /^ALTER TABLE `(\w+)` (ADD COLUMN|DROP COLUMN|ADD CONSTRAINT|DROP FOREIGN KEY) `(\w+)`/.exec(
          sql,
        );
      if (alter) {
        const name = alter[3];
        if (alter[2] === 'ADD COLUMN') tables[alter[1]].push(name);
        if (alter[2] === 'DROP COLUMN')
          tables[alter[1]].splice(tables[alter[1]].indexOf(name), 1);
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
    constraints,
  };
}

describe('CreateRoleAbacRules1797757431000', () => {
  const migration = new CreateRoleAbacRules1797757431000();

  it('adds the role columns once and creates the rule table with cascading links', async () => {
    const database = createDatabase({ role: ['id', 'name'] });

    await migration.up(database.runner);
    await migration.up(database.runner);

    expect(database.tables.role).toEqual(['id', 'name', 'conditions', 'scope']);
    expect(
      database.statements.filter((sql) =>
        sql.startsWith('ALTER TABLE `role` ADD COLUMN'),
      ),
    ).toHaveLength(2);
    const create = database.statements.find((sql) =>
      sql.startsWith('CREATE TABLE IF NOT EXISTS `iam_grant_rule`'),
    )!;
    expect(create).toContain(
      'UNIQUE INDEX `UQ_iam_grant_rule_roleId_resourceId` (`roleId`, `resourceId`)',
    );
    expect(create).toContain('`conditions` json NULL, `scope` json NULL');
    expect([...database.constraints].sort()).toEqual([
      'FK_iam_grant_rule_resourceId_resource',
      'FK_iam_grant_rule_roleId_role',
    ]);
    const links = database.statements.filter((sql) =>
      sql.startsWith('ALTER TABLE `iam_grant_rule` ADD CONSTRAINT'),
    );
    expect(links).toHaveLength(2);
    expect(
      links.every((sql) =>
        sql.endsWith('ON DELETE CASCADE ON UPDATE NO ACTION'),
      ),
    ).toBe(true);
  });

  it('drops the table, its links and the role columns on the way down', async () => {
    const database = createDatabase({ role: ['id', 'conditions', 'scope'] });
    await migration.up(database.runner);

    await migration.down(database.runner);
    await migration.down(database.runner);

    expect(database.tables.role).toEqual(['id']);
    expect(database.constraints.size).toBe(0);
    expect(
      database.statements.filter(
        (sql) => sql === 'DROP TABLE IF EXISTS `iam_grant_rule`',
      ),
    ).toHaveLength(2);
  });
});
