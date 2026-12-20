import { MigrationInterface, QueryRunner } from 'typeorm';

type NameRow = { COLUMN_NAME?: string };

const ROLE_COLUMNS: [string, string][] = [
  ['conditions', 'json NULL'],
  ['scope', 'json NULL'],
];

const LINKS: [string, string, string][] = [
  ['iam_grant_rule', 'roleId', 'role'],
  ['iam_grant_rule', 'resourceId', 'resource'],
];

export class CreateRoleAbacRules1797757431000 implements MigrationInterface {
  name = 'CreateRoleAbacRules1797757431000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const naming = queryRunner.connection.namingStrategy;
    const existing = await this.readColumns(queryRunner, 'role');
    for (const [name, definition] of ROLE_COLUMNS) {
      if (!existing.some((column) => column.COLUMN_NAME === name)) {
        await queryRunner.query(
          `ALTER TABLE \`role\` ADD COLUMN \`${name}\` ${definition}`,
        );
      }
    }
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `iam_grant_rule` (' +
        '`id` varchar(36) NOT NULL, `roleId` varchar(36) NOT NULL, `resourceId` varchar(36) NOT NULL, `conditions` json NULL, `scope` json NULL, ' +
        '`createDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updateDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        `UNIQUE INDEX \`${naming.uniqueConstraintName('iam_grant_rule', ['roleId', 'resourceId'])}\` (\`roleId\`, \`resourceId\`), ` +
        `INDEX \`${naming.indexName('iam_grant_rule', ['resourceId'])}\` (\`resourceId\`), ` +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    for (const [table, column, referenced] of LINKS) {
      const name = naming.foreignKeyName(table, [column], referenced, ['id']);
      if (!(await this.constraintExists(queryRunner, name))) {
        await queryRunner.query(
          `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` FOREIGN KEY (\`${column}\`) REFERENCES \`${referenced}\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const naming = queryRunner.connection.namingStrategy;
    for (const [table, column, referenced] of LINKS) {
      const name = naming.foreignKeyName(table, [column], referenced, ['id']);
      if (await this.constraintExists(queryRunner, name)) {
        await queryRunner.query(
          `ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${name}\``,
        );
      }
    }
    await queryRunner.query('DROP TABLE IF EXISTS `iam_grant_rule`');
    const existing = await this.readColumns(queryRunner, 'role');
    for (const [name] of ROLE_COLUMNS) {
      if (existing.some((column) => column.COLUMN_NAME === name)) {
        await queryRunner.query(`ALTER TABLE \`role\` DROP COLUMN \`${name}\``);
      }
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
