import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { AuditLog } from './audit-log.entity';
import { AuditQueryService, AUDIT_ACTION_LABELS } from './audit-query.service';

describe('AuditQueryService', () => {
  let eventRepository: { findAndCount: Mock };
  let requestRepository: { findAndCount: Mock };
  let service: AuditQueryService;

  beforeEach(() => {
    eventRepository = { findAndCount: vi.fn().mockResolvedValue([[], 0]) };
    requestRepository = { findAndCount: vi.fn().mockResolvedValue([[], 0]) };
    service = new AuditQueryService(eventRepository as any, requestRepository as any);
  });

  it('lists every event type with a label for the console', () => {
    const catalog = service.actionCatalog();

    expect(catalog).toContainEqual({ action: 'login.success', label: '登录成功' });
    expect(new Set(catalog.map(entry => entry.action)).size).toBe(catalog.length);
    expect(Object.keys(AUDIT_ACTION_LABELS)).toHaveLength(catalog.length);
  });

  it('pages the newest events first with the default page size', async () => {
    await service.securityEvents({ pageNo: undefined, pageSize: undefined } as any);

    expect(eventRepository.findAndCount).toHaveBeenCalledWith({ where: {}, order: { createDate: 'DESC' }, skip: 0, take: 20 });
  });

  it('filters events by account, action, result and a closed time range', async () => {
    await service.securityEvents({ pageNo: 3, pageSize: 10, userId: 'u1', action: 'login.failure', result: 'failure', from: '2026-01-01T00:00:00Z', to: '2026-01-31T23:59:59Z' });

    const { where, skip, take } = eventRepository.findAndCount.mock.calls[0][0];
    expect(where).toMatchObject({ userId: 'u1', action: 'login.failure', result: 'failure' });
    const range = where.createDate as unknown as { _type: string; value: { _type: string; value: Date }[] };
    expect(range._type).toBe('and');
    expect(range.value.map(operator => [operator._type, operator.value.toISOString()])).toEqual([
      ['moreThanOrEqual', '2026-01-01T00:00:00.000Z'],
      ['lessThanOrEqual', '2026-01-31T23:59:59.000Z']
    ]);
    expect([skip, take]).toEqual([20, 10]);
  });

  it('applies only one bound of the time range when just one is given', async () => {
    await service.securityEvents({ from: '2026-01-01T00:00:00Z' } as any);
    await service.securityEvents({ to: '2026-01-31T23:59:59Z' } as any);

    expect(eventRepository.findAndCount.mock.calls[0][0].where.createDate).toEqual(expect.objectContaining({ _type: 'moreThanOrEqual' }));
    expect(eventRepository.findAndCount.mock.calls[1][0].where.createDate).toEqual(expect.objectContaining({ _type: 'lessThanOrEqual' }));
  });

  it('lists request audit entries by method and a path fragment', async () => {
    await service.requests({ pageNo: 1, pageSize: 5, method: 'post', path: '/api/users', userId: 'u1' } as any);

    const { where } = requestRepository.findAndCount.mock.calls[0][0];
    expect(where).toMatchObject({ userId: 'u1', method: 'POST' });
    const path = where.path as unknown as { _type: string; value: string };
    expect(path._type).toBe('like');
    expect(path.value).toBe('%/api/users%');
  });
});
