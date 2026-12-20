import { MigrationInterface, QueryRunner } from 'typeorm';

const ADDED_COLUMNS: [string, string][] = [
  ['apiV3Key', 'varchar(255) NULL'],
  ['serialNo', 'varchar(255) NULL'],
  ['privateKey', 'varchar(255) NULL'],
  ['platformSerial', 'varchar(255) NULL'],
  ['platformPublicKey', 'varchar(255) NULL']
];

const RELAXED_COLUMNS = ['partnerKey', 'pfx', 'spbillCreateIp'];

type ColumnRow = { name: string; nullable: 'YES' | 'NO' };

export class AddWeixinPayApiV3Credentials1797707438884 implements MigrationInterface {
  name = 'AddWeixinPayApiV3Credentials1797707438884';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns = await this.readColumns(queryRunner);
    for (const [name, definition] of ADDED_COLUMNS) {
      if (!columns.some(column => column.name === name)) {
        await queryRunner.query(`ALTER TABLE \`weixin_pay\` ADD COLUMN \`${name}\` ${definition}`);
      }
    }
    for (const name of RELAXED_COLUMNS) {
      if (columns.some(column => column.name === name && column.nullable === 'NO')) {
        await queryRunner.query(`ALTER TABLE \`weixin_pay\` MODIFY \`${name}\` varchar(255) NULL`);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [name] of ADDED_COLUMNS) {
      await queryRunner.query(`ALTER TABLE \`weixin_pay\` DROP COLUMN \`${name}\``);
    }
  }

  private async readColumns(queryRunner: QueryRunner): Promise<ColumnRow[]> {
    const rows: { COLUMN_NAME: string; IS_NULLABLE: 'YES' | 'NO' }[] = await queryRunner.query(
      "SELECT `COLUMN_NAME`, `IS_NULLABLE` FROM `INFORMATION_SCHEMA`.`COLUMNS` WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME` = 'weixin_pay'"
    );
    return rows.map(row => ({ name: row.COLUMN_NAME, nullable: row.IS_NULLABLE }));
  }
}
