import { MigrationInterface, QueryRunner } from 'typeorm';

type NameRow = { COLUMN_NAME?: string };

const USER_COLUMNS: [string, string][] = [
  ['kind', "varchar(16) NOT NULL DEFAULT 'customer'"],
  ['deptId', 'varchar(36) NULL'],
  ['mustChangePassword', 'tinyint NOT NULL DEFAULT 0'],
];

const SESSION_COLUMNS: [string, string][] = [
  ['mustChangePassword', 'tinyint NOT NULL DEFAULT 0'],
];

const STAFF_BACKFILL =
  "UPDATE `user` u SET u.`kind` = 'staff' WHERE u.`isSuper` = 1 OR u.`username` IS NOT NULL " +
  'OR EXISTS (SELECT 1 FROM `user_roles_role` r WHERE r.`userId` = u.`id`)';

const LINKS: [string, string, string][] = [
  ['user', 'deptId', 'department'],
  ['department', 'parentId', 'department'],
];

export class CreateDepartmentAndAccountKind1797755086000 implements MigrationInterface {
  name = 'CreateDepartmentAndAccountKind1797755086000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `department` (' +
        '`id` varchar(36) NOT NULL, `name` varchar(64) NOT NULL, `sort` int NOT NULL DEFAULT 0, `areaCode` varchar(12) NULL, ' +
        '`isActive` tinyint NOT NULL DEFAULT 1, `parentId` varchar(36) NULL, ' +
        '`createDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updateDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await this.addColumns(queryRunner, 'user', USER_COLUMNS);
    await this.addColumns(queryRunner, 'iam_session', SESSION_COLUMNS);
    await queryRunner.query(STAFF_BACKFILL);
    for (const [table, column, referenced] of LINKS) {
      await this.addIndex(queryRunner, table, column);
      await this.addForeignKey(queryRunner, table, column, referenced);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column, referenced] of [...LINKS].reverse()) {
      await this.dropForeignKey(queryRunner, table, column, referenced);
      await this.dropIndex(queryRunner, table, column);
    }
    await this.dropColumns(queryRunner, 'user', USER_COLUMNS);
    await this.dropColumns(queryRunner, 'iam_session', SESSION_COLUMNS);
    await queryRunner.query('DROP TABLE IF EXISTS `department`');
  }

  private async addColumns(
    queryRunner: QueryRunner,
    table: string,
    columns: [string, string][],
  ): Promise<void> {
    const existing = await this.readColumns(queryRunner, table);
    for (const [name, definition] of columns) {
      if (!existing.some((column) => column.COLUMN_NAME === name)) {
        await queryRunner.query(
          `ALTER TABLE \`${table}\` ADD COLUMN \`${name}\` ${definition}`,
        );
      }
    }
  }

  private async dropColumns(
    queryRunner: QueryRunner,
    table: string,
    columns: [string, string][],
  ): Promise<void> {
    const existing = await this.readColumns(queryRunner, table);
    for (const [name] of columns) {
      if (existing.some((column) => column.COLUMN_NAME === name)) {
        await queryRunner.query(
          `ALTER TABLE \`${table}\` DROP COLUMN \`${name}\``,
        );
      }
    }
  }

  private async addIndex(
    queryRunner: QueryRunner,
    table: string,
    column: string,
  ): Promise<void> {
    const name = queryRunner.connection.namingStrategy.indexName(table, [
      column,
    ]);
    if (!(await this.indexExists(queryRunner, table, name))) {
      await queryRunner.query(
        `ALTER TABLE \`${table}\` ADD INDEX \`${name}\` (\`${column}\`)`,
      );
    }
  }

  private async dropIndex(
    queryRunner: QueryRunner,
    table: string,
    column: string,
  ): Promise<void> {
    const name = queryRunner.connection.namingStrategy.indexName(table, [
      column,
    ]);
    if (await this.indexExists(queryRunner, table, name)) {
      await queryRunner.query(
        `ALTER TABLE \`${table}\` DROP INDEX \`${name}\``,
      );
    }
  }

  private async addForeignKey(
    queryRunner: QueryRunner,
    table: string,
    column: string,
    referenced: string,
  ): Promise<void> {
    const name = queryRunner.connection.namingStrategy.foreignKeyName(
      table,
      [column],
      referenced,
      ['id'],
    );
    if (!(await this.constraintExists(queryRunner, name))) {
      await queryRunner.query(
        `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` FOREIGN KEY (\`${column}\`) REFERENCES \`${referenced}\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
      );
    }
  }

  private async dropForeignKey(
    queryRunner: QueryRunner,
    table: string,
    column: string,
    referenced: string,
  ): Promise<void> {
    const name = queryRunner.connection.namingStrategy.foreignKeyName(
      table,
      [column],
      referenced,
      ['id'],
    );
    if (await this.constraintExists(queryRunner, name)) {
      await queryRunner.query(
        `ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${name}\``,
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

  private async indexExists(
    queryRunner: QueryRunner,
    table: string,
    name: string,
  ): Promise<boolean> {
    const rows = (await queryRunner.query(
      'SELECT `INDEX_NAME` FROM `INFORMATION_SCHEMA`.`STATISTICS` WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME` = ? AND `INDEX_NAME` = ?',
      [table, name],
    )) as NameRow[];
    return rows.length > 0;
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
