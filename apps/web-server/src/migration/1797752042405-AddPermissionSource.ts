import { MigrationInterface, QueryRunner } from 'typeorm';

type ColumnRow = { name: string };

const ADDED_COLUMNS: [string, string][] = [
  ['module', 'varchar(32) NULL'],
  ['source', "varchar(16) NOT NULL DEFAULT 'manual'"],
];

export class AddPermissionSource1797752042405 implements MigrationInterface {
  name = 'AddPermissionSource1797752042405';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns = await this.readColumns(queryRunner);
    for (const [name, definition] of ADDED_COLUMNS) {
      if (!columns.some((column) => column.name === name)) {
        await queryRunner.query(
          `ALTER TABLE \`resource\` ADD COLUMN \`${name}\` ${definition}`,
        );
      }
    }
    await queryRunner.query(
      "UPDATE `resource` SET `module` = SUBSTRING(`key`, 1, LOCATE('_', `key`) - 1) WHERE `module` IS NULL AND LOCATE('_', `key`) > 0",
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [name] of ADDED_COLUMNS) {
      await queryRunner.query(
        `ALTER TABLE \`resource\` DROP COLUMN \`${name}\``,
      );
    }
  }

  private async readColumns(queryRunner: QueryRunner): Promise<ColumnRow[]> {
    const rows: { COLUMN_NAME: string }[] = await queryRunner.query(
      "SELECT `COLUMN_NAME` FROM `INFORMATION_SCHEMA`.`COLUMNS` WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME` = 'resource'",
    );
    return rows.map((row) => ({ name: row.COLUMN_NAME }));
  }
}
