import { LessThan } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { CronExpression } from '@nestjs/schedule';
import { AuditRetentionService } from './audit-retention.service';

const NOW = Date.parse('2026-04-01T03:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

describe('AuditRetentionService', () => {
  let eventRepository: { delete: Mock };
  let requestRepository: { delete: Mock };
  let sessionRepository: { delete: Mock };
  let service: AuditRetentionService;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    eventRepository = { delete: vi.fn().mockResolvedValue({ affected: 12 }) };
    requestRepository = { delete: vi.fn().mockResolvedValue({ affected: 3 }) };
    sessionRepository = { delete: vi.fn().mockResolvedValue({ affected: 40 }) };
    service = new AuditRetentionService(eventRepository as any, requestRepository as any, sessionRepository as any);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is a daily job', () => {
    expect(typeof service.purgeExpired).toBe('function');
    expect(CronDecoratorOf(service)).toBe(CronExpression.EVERY_DAY_AT_3AM);
  });

  it('removes audit rows older than the retention period and expired sessions after a grace week', async () => {
    await expect(service.purgeExpired(new Date(NOW))).resolves.toEqual({ events: 12, requests: 3, sessions: 40 });

    const cutoff = new Date(NOW - 90 * DAY_MS);
    expect(eventRepository.delete).toHaveBeenCalledWith({ createDate: LessThan(cutoff) });
    expect(requestRepository.delete).toHaveBeenCalledWith({ createDate: LessThan(cutoff) });
    expect((sessionRepository.delete.mock.calls[0][0] as { absoluteExpiresAt: Date }).absoluteExpiresAt).toEqual(LessThan(new Date(NOW - 7 * DAY_MS)));
  });

  it('keeps the audit trail forever when the retention is switched off', async () => {
    vi.resetModules();
    vi.stubEnv('LWS_AUDIT_RETENTION_DAYS', '0');
    const { AuditRetentionService: Forever } = await import('./audit-retention.service');
    const forever = new Forever(eventRepository as any, requestRepository as any, sessionRepository as any);

    await forever.purgeExpired(new Date(NOW));

    expect(eventRepository.delete).not.toHaveBeenCalled();
    expect(requestRepository.delete).not.toHaveBeenCalled();
    expect(sessionRepository.delete).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });
});

function CronDecoratorOf(target: AuditRetentionService): string | undefined {
  const options = Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', target.purgeExpired) as { cronTime: string } | undefined;
  return options?.cronTime;
}
