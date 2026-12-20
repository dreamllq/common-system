import { describe, it, expect, vi } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { CreateIamTables1797745362636 } from './1797745362636-CreateIamTables';

describe('CreateIamTables1797745362636', () => {
  it('creates the session and audit tables without failing on re-runs', async () => {
    const query = vi.fn(async (_sql: string) => [] as unknown[]);
    const runner = { query } as unknown as QueryRunner;

    await new CreateIamTables1797745362636().up(runner);

    expect(query).toHaveBeenCalledTimes(2);
    const statements = query.mock.calls.map(([sql]) => sql as string);
    expect(statements[0]).toContain('CREATE TABLE IF NOT EXISTS `iam_session`');
    expect(statements[0]).toContain('INDEX `IDX_d1d8cbc7afd3164da018be4869` (`userId`, `revokedAt`)');
    expect(statements[1]).toContain('CREATE TABLE IF NOT EXISTS `iam_audit_event`');
    expect(statements[1]).toContain('`details` json NULL');
  });

  it('drops the tables on the way down', async () => {
    const query = vi.fn(async (_sql: string) => [] as unknown[]);
    const runner = { query } as unknown as QueryRunner;

    await new CreateIamTables1797745362636().down(runner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual(['DROP TABLE `iam_audit_event`', 'DROP TABLE `iam_session`']);
  });
});
