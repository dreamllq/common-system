import { MigrationInterface, QueryRunner } from 'typeorm';

type NameRow = { COLUMN_NAME?: string };

export const CONSOLE_SYSTEM_ID = '00000000-0000-4000-8000-000000000001';
export const CLIENT_SYSTEM_ID = '00000000-0000-4000-8000-000000000002';

const TABLES = [
  {
    name: 'iam_system',
    sql:
      'CREATE TABLE IF NOT EXISTS `iam_system` (' +
      '`id` varchar(36) NOT NULL, `code` varchar(64) NOT NULL, `name` varchar(64) NOT NULL, `kind` varchar(16) NOT NULL, ' +
      "`desc` varchar(255) NOT NULL DEFAULT '', `isActive` tinyint NOT NULL DEFAULT 1, `builtin` tinyint NOT NULL DEFAULT 0, " +
      '`createDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updateDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
      'PRIMARY KEY (`id`)) ENGINE=InnoDB',
  },
  {
    name: 'iam_account_system',
    sql:
      'CREATE TABLE IF NOT EXISTS `iam_account_system` (' +
      '`userId` varchar(36) NOT NULL, `systemId` varchar(36) NOT NULL, `createDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
      'PRIMARY KEY (`userId`, `systemId`)) ENGINE=InnoDB',
  },
];

const LINKS: [string, string, string][] = [
  ['iam_account_system', 'userId', 'user'],
  ['iam_account_system', 'systemId', 'iam_system'],
  ['role', 'systemId', 'iam_system'],
];

export class CreateIamSystems1797764000000 implements MigrationInterface {
  name = 'CreateIamSystems1797764000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(table.sql);
    }
    const roleColumns = await this.readColumns(queryRunner, 'role');
    if (!roleColumns.some((column) => column.COLUMN_NAME === 'systemId')) {
      await queryRunner.query(
        'ALTER TABLE `role` ADD COLUMN `systemId` varchar(36) NULL',
      );
    }
    if (
      !(await this.readColumns(queryRunner, 'iam_session')).some(
        (column) => column.COLUMN_NAME === 'systemCode',
      )
    ) {
      await queryRunner.query(
        'ALTER TABLE `iam_session` ADD COLUMN `systemCode` varchar(64) NULL',
      );
    }
    const naming = queryRunner.connection.namingStrategy;
    await this.runOnce(
      queryRunner,
      'IDX_iam_system_code',
      `ALTER TABLE \`iam_system\` ADD UNIQUE INDEX \`${naming.uniqueConstraintName('iam_system', ['code'])}\` (\`code\`)`,
    );
    await this.runOnce(
      queryRunner,
      'IDX_iam_account_system_systemId',
      'ALTER TABLE `iam_account_system` ADD INDEX `IDX_iam_account_system_systemId` (`systemId`)',
    );
    await this.runOnce(
      queryRunner,
      'IDX_role_systemId',
      'ALTER TABLE `role` ADD INDEX `IDX_role_systemId` (`systemId`)',
    );
    for (const [table, column, referenced] of LINKS) {
      const name = naming.foreignKeyName(table, [column], referenced, ['id']);
      if (!(await this.constraintExists(queryRunner, name))) {
        const action = table === 'role' ? 'RESTRICT' : 'CASCADE';
        await queryRunner.query(
          `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` FOREIGN KEY (\`${column}\`) REFERENCES \`${referenced}\`(\`id\`) ON DELETE ${action} ON UPDATE NO ACTION`,
        );
      }
    }
    await queryRunner.query(
      "INSERT INTO `iam_system` (`id`, `code`, `name`, `kind`, `desc`, `builtin`) SELECT ?, 'console', '控制台', 'console', '后台管理控制台', 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `iam_system` WHERE `code` = 'console')",
      [CONSOLE_SYSTEM_ID],
    );
    await queryRunner.query(
      "INSERT INTO `iam_system` (`id`, `code`, `name`, `kind`, `desc`, `builtin`) SELECT ?, 'client', '客户端', 'client', '小程序与 H5 等面向客户的入口', 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `iam_system` WHERE `code` = 'client')",
      [CLIENT_SYSTEM_ID],
    );
    await queryRunner.query(
      "UPDATE `role` r SET r.`systemId` = (SELECT s.`id` FROM `iam_system` s WHERE s.`code` = 'console') WHERE r.`systemId` IS NULL",
    );
    await queryRunner.query(
      "INSERT INTO `iam_account_system` (`userId`, `systemId`) SELECT u.`id`, s.`id` FROM `user` u JOIN `iam_system` s ON s.`code` = 'client' WHERE NOT EXISTS (SELECT 1 FROM `iam_account_system` g WHERE g.`userId` = u.`id` AND g.`systemId` = s.`id`)",
    );
    await queryRunner.query(
      "INSERT INTO `iam_account_system` (`userId`, `systemId`) SELECT u.`id`, s.`id` FROM `user` u JOIN `iam_system` s ON s.`code` = 'console' WHERE u.`kind` = 'staff' AND NOT EXISTS (SELECT 1 FROM `iam_account_system` g WHERE g.`userId` = u.`id` AND g.`systemId` = s.`id`)",
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const naming = queryRunner.connection.namingStrategy;
    for (const [table, column, referenced] of [...LINKS].reverse()) {
      const name = naming.foreignKeyName(table, [column], referenced, ['id']);
      if (await this.constraintExists(queryRunner, name)) {
        await queryRunner.query(
          `ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${name}\``,
        );
      }
    }
    await this.dropIndex(
      queryRunner,
      'iam_system',
      naming.uniqueConstraintName('iam_system', ['code']),
    );
    await this.dropIndex(
      queryRunner,
      'iam_account_system',
      'IDX_iam_account_system_systemId',
    );
    await this.dropIndex(queryRunner, 'role', 'IDX_role_systemId');
    if (
      (await this.readColumns(queryRunner, 'iam_session')).some(
        (column) => column.COLUMN_NAME === 'systemCode',
      )
    ) {
      await queryRunner.query(
        'ALTER TABLE `iam_session` DROP COLUMN `systemCode`',
      );
    }
    await queryRunner.query('DROP TABLE IF EXISTS `iam_account_system`');
    await queryRunner.query('DROP TABLE IF EXISTS `iam_system`');
    if (
      (await this.readColumns(queryRunner, 'role')).some(
        (column) => column.COLUMN_NAME === 'systemId',
      )
    ) {
      await queryRunner.query('ALTER TABLE `role` DROP COLUMN `systemId`');
    }
  }

  private async runOnce(
    queryRunner: QueryRunner,
    marker: string,
    statement: string,
  ): Promise<void> {
    const indexName = /INDEX `([^`]+)`/.exec(statement)?.[1];
    const existing = (await queryRunner.query(
      'SELECT `INDEX_NAME` FROM `INFORMATION_SCHEMA`.`STATISTICS` WHERE `TABLE_SCHEMA` = DATABASE() AND `INDEX_NAME` = ?',
      [indexName ?? marker],
    )) as NameRow[];
    if (existing.length === 0) {
      await queryRunner.query(statement);
    }
  }

  private async dropIndex(
    queryRunner: QueryRunner,
    table: string,
    name: string,
  ): Promise<void> {
    const existing = (await queryRunner.query(
      'SELECT `INDEX_NAME` FROM `INFORMATION_SCHEMA`.`STATISTICS` WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME` = ? AND `INDEX_NAME` = ?',
      [table, name],
    )) as NameRow[];
    if (existing.length > 0) {
      await queryRunner.query(
        `ALTER TABLE \`${table}\` DROP INDEX \`${name}\``,
      );
    }
  }

  private async readColumns(
    queryRunner: QueryRunner,
    table: string,
  ): Promise<NameRow[]> {
    return queryRunner.query(
      'SELECT `COLUMN_NAME` FROM `INFORMATION_SCHEMA`.`COLUMNS` WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME` = ?',
      [table],
    );
  }

  private async constraintExists(
    queryRunner: QueryRunner,
    name: string,
  ): Promise<boolean> {
    const rows = (await queryRunner.query(
      'SELECT `CONSTRAINT_NAME` FROM `information_schema`.`REFERENTIAL_CONSTRAINTS` WHERE `CONSTRAINT_SCHEMA` = DATABASE() AND `CONSTRAINT_NAME` = ?',
      [name],
    )) as NameRow[];
    return rows.length > 0;
  }
}
