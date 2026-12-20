import { describe, it, expect, vi } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { CreateIamPasswordHistory1797748504796 } from './1797748504796-CreateIamPasswordHistory';

describe('CreateIamPasswordHistory1797748504796', () => {
  it('creates the history table guarded against re-runs and drops it on the way down', async () => {
    const query = vi.fn(async (_sql: string) => [] as unknown[]);
    const runner = { query } as unknown as QueryRunner;

    await new CreateIamPasswordHistory1797748504796().up(runner);
    await new CreateIamPasswordHistory1797748504796().down(runner);

    const statements = query.mock.calls.map(([sql]) => sql);
    expect(statements[0]).toContain('CREATE TABLE IF NOT EXISTS `iam_password_history`');
    expect(statements[0]).toContain('INDEX `IDX_e5ab1cc7f0ef9a57a58e3c2814` (`userId`, `id`)');
    expect(statements[1]).toBe('DROP TABLE `iam_password_history`');
  });
});
