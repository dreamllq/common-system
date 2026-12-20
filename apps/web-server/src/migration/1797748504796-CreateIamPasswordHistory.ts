import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateIamPasswordHistory1797748504796 implements MigrationInterface {
  name = 'CreateIamPasswordHistory1797748504796';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `iam_password_history` (' +
        '`id` int NOT NULL AUTO_INCREMENT, `userId` char(36) NOT NULL, `hash` varchar(255) NOT NULL, ' +
        '`createDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP, ' +
        'INDEX `IDX_e5ab1cc7f0ef9a57a58e3c2814` (`userId`, `id`), PRIMARY KEY (`id`)) ENGINE=InnoDB'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `iam_password_history`');
  }
}
