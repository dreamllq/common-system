import { MigrationInterface, QueryRunner } from 'typeorm';

const RENAMED_KEYS: [string, string][] = [
  ['users-read', 'users_read'],
  ['users-create', 'users_create'],
  ['users-update', 'users_update'],
  ['users-delete', 'users_delete'],
  ['roles-read', 'roles_read'],
  ['roles-create', 'roles_create'],
  ['roles-update', 'roles_update'],
  ['roles-delete', 'roles_delete'],
  ['setting-read', 'setting_read'],
  ['setting-create', 'setting_write'],
  ['setting-update', 'setting_write'],
  ['setting-delete', 'setting_write']
];

const KEYS_THAT_MERGED = new Set(['setting_write']);

export class RenameLegacyResourceKeys1797704479586 implements MigrationInterface {
  name = 'RenameLegacyResourceKeys1797704479586';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [legacy, current] of RENAMED_KEYS) {
      const legacyRows: { id: string }[] = await queryRunner.query('SELECT `id` FROM `resource` WHERE `key` = ?', [legacy]);
      for (const { id } of legacyRows) {
        const currentRows: { id: string }[] = await queryRunner.query('SELECT `id` FROM `resource` WHERE `key` = ? AND `id` <> ?', [
          current,
          id
        ]);
        if (currentRows.length === 0) {
          await queryRunner.query('UPDATE `resource` SET `key` = ? WHERE `id` = ?', [current, id]);
          continue;
        }
        const currentId = currentRows[0].id;
        await queryRunner.query(
          'INSERT IGNORE INTO `role_resources_resource` (`roleId`, `resourceId`) SELECT `roleId`, ? FROM `role_resources_resource` WHERE `resourceId` = ?',
          [currentId, id]
        );
        await queryRunner.query('DELETE FROM `role_resources_resource` WHERE `resourceId` = ?', [id]);
        await queryRunner.query('DELETE FROM `resource` WHERE `id` = ?', [id]);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [legacy, current] of RENAMED_KEYS) {
      if (KEYS_THAT_MERGED.has(current)) {
        continue;
      }
      await queryRunner.query('UPDATE `resource` SET `key` = ? WHERE `key` = ?', [legacy, current]);
    }
    const unread: unknown[] = await queryRunner.query('SELECT `id` FROM `resource` WHERE `key` = ?', ['setting-read']);
    if (unread.length === 0) {
      await queryRunner.query('UPDATE `resource` SET `key` = ? WHERE `key` = ?', ['setting-read', 'setting_write']);
    }
  }
}
