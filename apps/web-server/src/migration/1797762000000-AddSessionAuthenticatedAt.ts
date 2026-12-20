import { MigrationInterface, QueryRunner } from 'typeorm';

type NameRow = { COLUMN_NAME?: string };

export class AddSessionAuthenticatedAt1797762000000 implements MigrationInterface {
  name = 'AddSessionAuthenticatedAt1797762000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (
      !(await this.readColumns(queryRunner)).some(
        (column) => column.COLUMN_NAME === 'authenticatedAt',
      )
    ) {
      await queryRunner.query(
        'ALTER TABLE `iam_session` ADD COLUMN `authenticatedAt` datetime NULL',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (
      (await this.readColumns(queryRunner)).some(
        (column) => column.COLUMN_NAME === 'authenticatedAt',
      )
    ) {
      await queryRunner.query(
        'ALTER TABLE `iam_session` DROP COLUMN `authenticatedAt`',
      );
    }
  }

  private async readColumns(queryRunner: QueryRunner): Promise<NameRow[]> {
    return queryRunner.query(
      "SELECT `COLUMN_NAME` FROM `INFORMATION_SCHEMA`.`COLUMNS` WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME` = 'iam_session'",
    );
  }
}
