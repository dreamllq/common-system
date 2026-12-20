import { MigrationInterface, QueryRunner } from 'typeorm';

type NameRow = { CONSTRAINT_NAME?: string };

const PROVIDERS: [string, string][] = [
  ['wechat', '微信'],
  ['qq', 'QQ'],
  ['dingtalk', '钉钉'],
  ['feishu', '飞书']
];

export class CreateIamIdentity1797776000000 implements MigrationInterface {
  name = 'CreateIamIdentity1797776000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `iam_identity_provider` (' +
        "`id` varchar(36) NOT NULL, `provider` varchar(32) NOT NULL, `name` varchar(64) NOT NULL, `enabled` tinyint NOT NULL DEFAULT 0, " +
        "`clientId` varchar(255) NOT NULL DEFAULT '', `clientSecret` varchar(255) NOT NULL DEFAULT '', `scopes` varchar(255) NOT NULL DEFAULT '', " +
        "`autoRegister` tinyint NOT NULL DEFAULT 0, `redirectUri` varchar(500) NOT NULL DEFAULT '', `endpoints` json NULL, " +
        '`createDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updateDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB'
    );
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `iam_identity` (' +
        '`id` varchar(36) NOT NULL, `userId` varchar(36) NOT NULL, `provider` varchar(32) NOT NULL, `openId` varchar(128) NOT NULL, ' +
        "`unionId` varchar(128) NULL, `nickname` varchar(255) NULL, `avatar` varchar(500) NULL, " +
        '`createDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updateDate` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB'
    );
    const naming = queryRunner.connection.namingStrategy;
    const providerUnique = naming.uniqueConstraintName('iam_identity_provider', ['provider']);
    const identityUnique = naming.uniqueConstraintName('iam_identity', ['provider', 'openId']);
    const openIdIndex = naming.indexName('iam_identity', ['openId']);
    const userIndex = naming.indexName('iam_identity', ['userId']);
    for (const [table, name, statement] of [
      ['iam_identity_provider', providerUnique, `ALTER TABLE \`iam_identity_provider\` ADD UNIQUE INDEX \`${providerUnique}\` (\`provider\`)`],
      ['iam_identity', identityUnique, `ALTER TABLE \`iam_identity\` ADD UNIQUE INDEX \`${identityUnique}\` (\`provider\`, \`openId\`)`],
      ['iam_identity', openIdIndex, `ALTER TABLE \`iam_identity\` ADD INDEX \`${openIdIndex}\` (\`openId\`)`],
      ['iam_identity', userIndex, `ALTER TABLE \`iam_identity\` ADD INDEX \`${userIndex}\` (\`userId\`)`]
    ] as [string, string, string][]) {
      if (!(await this.indexExists(queryRunner, table, name))) {
        await queryRunner.query(statement);
      }
    }
    const foreignKey = naming.foreignKeyName('iam_identity', ['userId'], 'user', ['id']);
    if (!(await this.constraintExists(queryRunner, foreignKey))) {
      await queryRunner.query(
        `ALTER TABLE \`iam_identity\` ADD CONSTRAINT \`${foreignKey}\` FOREIGN KEY (\`userId\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`
      );
    }
    for (const [provider, name] of PROVIDERS) {
      await queryRunner.query(
        'INSERT INTO `iam_identity_provider` (`id`, `provider`, `name`) SELECT REPLACE(UUID(), \'-\', \'\'), ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `iam_identity_provider` WHERE `provider` = ?)',
        [provider, name, provider]
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const foreignKey = queryRunner.connection.namingStrategy.foreignKeyName('iam_identity', ['userId'], 'user', ['id']);
    if (await this.constraintExists(queryRunner, foreignKey)) {
      await queryRunner.query(`ALTER TABLE \`iam_identity\` DROP FOREIGN KEY \`${foreignKey}\``);
    }
    await queryRunner.query('DROP TABLE IF EXISTS `iam_identity`');
    await queryRunner.query('DROP TABLE IF EXISTS `iam_identity_provider`');
  }

  private async indexExists(queryRunner: QueryRunner, table: string, name: string): Promise<boolean> {
    const rows = (await queryRunner.query(
      "SELECT `INDEX_NAME` FROM `INFORMATION_SCHEMA`.`STATISTICS` WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME` = ? AND `INDEX_NAME` = ?",
      [table, name]
    )) as NameRow[];
    return rows.length > 0;
  }

  private async constraintExists(queryRunner: QueryRunner, name: string): Promise<boolean> {
    const rows = (await queryRunner.query(
      "SELECT `CONSTRAINT_NAME` FROM `information_schema`.`REFERENTIAL_CONSTRAINTS` WHERE `CONSTRAINT_SCHEMA` = DATABASE() AND `CONSTRAINT_NAME` = ?",
      [name]
    )) as NameRow[];
    return rows.length > 0;
  }
}
