import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateIamTables1797745362636 implements MigrationInterface {
  name = 'CreateIamTables1797745362636';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `iam_session` (' +
        '`id` varchar(36) NOT NULL, `userId` char(36) NOT NULL, `refreshTokenHash` varchar(64) NOT NULL, `mode` varchar(16) NOT NULL, ' +
        '`authMethods` varchar(100) NOT NULL, `ip` varchar(64) NULL, `userAgent` varchar(500) NULL, ' +
        '`createDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP, `lastRefreshedAt` datetime NOT NULL, `idleExpiresAt` datetime NOT NULL, ' +
        '`absoluteExpiresAt` datetime NOT NULL, `revokedAt` datetime NULL, `revokeReason` varchar(40) NULL, ' +
        'INDEX `IDX_d1d8cbc7afd3164da018be4869` (`userId`, `revokedAt`), PRIMARY KEY (`id`)) ENGINE=InnoDB'
    );
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `iam_audit_event` (' +
        '`id` varchar(36) NOT NULL, `userId` char(36) NULL, `sessionId` varchar(36) NULL, `action` varchar(64) NOT NULL, ' +
        '`result` varchar(16) NOT NULL, `reason` varchar(255) NULL, `target` varchar(100) NULL, `ip` varchar(64) NULL, ' +
        '`userAgent` varchar(255) NULL, `details` json NULL, `createDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP, ' +
        'INDEX `IDX_a1b4554136ce5fbd83d64096f7` (`userId`, `createDate`), INDEX `IDX_0e164659e16c34bb6d4344fc11` (`action`, `createDate`), ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `iam_audit_event`');
    await queryRunner.query('DROP TABLE `iam_session`');
  }
}
