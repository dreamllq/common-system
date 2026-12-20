import { describe, it, expect } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { AddWeixinPayApiV3Credentials1797707438884 } from './1797707438884-AddWeixinPayApiV3Credentials';

function createDatabase(columns: { name: string; nullable: 'YES' | 'NO' }[]) {
  const statements: string[] = [];
  const runner = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.startsWith('SELECT `COLUMN_NAME`')) {
        return columns.map(column => ({ COLUMN_NAME: column.name, IS_NULLABLE: column.nullable }));
      }
      const alter = /^ALTER TABLE `weixin_pay` (ADD COLUMN|MODIFY|DROP COLUMN) `(\w+)`/.exec(sql);
      if (!alter) throw new Error(`unexpected statement: ${sql}`);
      const [, action, name] = alter;
      if (action === 'ADD COLUMN') columns.push({ name, nullable: 'YES' });
      if (action === 'MODIFY') columns.find(column => column.name === name)!.nullable = 'YES';
      if (action === 'DROP COLUMN') columns.splice(columns.findIndex(column => column.name === name), 1);
      return [];
    }
  };
  return { runner: runner as unknown as QueryRunner, columns, statements };
}

const LEGACY: { name: string; nullable: 'YES' | 'NO' }[] = [
  { name: 'id', nullable: 'NO' },
  { name: 'mchid', nullable: 'NO' },
  { name: 'partnerKey', nullable: 'NO' },
  { name: 'pfx', nullable: 'NO' },
  { name: 'notifyUrl', nullable: 'NO' },
  { name: 'spbillCreateIp', nullable: 'NO' }
];

describe('AddWeixinPayApiV3Credentials1797707438884', () => {
  const migration = new AddWeixinPayApiV3Credentials1797707438884();

  it('adds the v3 credential columns and relaxes the v2 ones on a legacy table', async () => {
    const database = createDatabase(LEGACY.map(column => ({ ...column })));

    await migration.up(database.runner);

    expect(database.columns.map(column => `${column.name}:${column.nullable}`)).toEqual([
      'id:NO',
      'mchid:NO',
      'partnerKey:YES',
      'pfx:YES',
      'notifyUrl:NO',
      'spbillCreateIp:YES',
      'apiV3Key:YES',
      'serialNo:YES',
      'privateKey:YES',
      'platformSerial:YES',
      'platformPublicKey:YES'
    ]);
  });

  it('is a no-op when every column is already in place', async () => {
    const database = createDatabase([
      ...LEGACY.map(column => ({ ...column, nullable: 'YES' as const })),
      { name: 'apiV3Key', nullable: 'YES' },
      { name: 'serialNo', nullable: 'YES' },
      { name: 'privateKey', nullable: 'YES' },
      { name: 'platformSerial', nullable: 'YES' },
      { name: 'platformPublicKey', nullable: 'YES' }
    ]);

    await migration.up(database.runner);

    expect(database.statements.filter(statement => statement.startsWith('ALTER'))).toEqual([]);
  });

  it('drops the credential columns on the way down', async () => {
    const database = createDatabase([...LEGACY.map(column => ({ ...column })), { name: 'apiV3Key', nullable: 'YES' }]);

    await migration.down(database.runner);

    expect(database.columns.some(column => column.name === 'apiV3Key')).toBe(false);
  });
});
