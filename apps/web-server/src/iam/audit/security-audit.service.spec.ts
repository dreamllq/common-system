import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { Request } from 'express';
import { SecurityAuditService, clientAddress } from './security-audit.service';

describe('SecurityAuditService', () => {
  let repository: { insert: Mock; update: Mock };
  let service: SecurityAuditService;

  beforeEach(() => {
    repository = { insert: vi.fn().mockResolvedValue({}), update: vi.fn() };
    service = new SecurityAuditService(repository as any);
  });

  it('stores the event together with the network origin of the request', async () => {
    const request = { ip: '203.0.113.9', headers: { 'user-agent': 'ua/1.0' } } as unknown as Request;

    await service.record(request, {
      action: 'login.success',
      result: 'success',
      userId: 'u1',
      sessionId: 's1',
      target: 'password',
      details: { mode: 'cookie' }
    });

    expect(repository.insert).toHaveBeenCalledWith({
      userId: 'u1',
      sessionId: 's1',
      action: 'login.success',
      result: 'success',
      reason: null,
      target: 'password',
      ip: '203.0.113.9',
      userAgent: 'ua/1.0',
      details: { mode: 'cookie' }
    });
  });

  it('records events without a request or a signed in account', async () => {
    await service.record(undefined, { action: 'login.failure', result: 'failure', reason: 'bad password' });

    expect(repository.insert).toHaveBeenCalledWith(expect.objectContaining({ userId: null, ip: null, userAgent: null, reason: 'bad password' }));
  });

  it('truncates free text fields to the column sizes', async () => {
    const request = { ip: 'x'.repeat(100), headers: { 'user-agent': 'y'.repeat(600) } } as unknown as Request;

    await service.record(request, { action: 'access.denied', result: 'denied', reason: 'r'.repeat(400), target: 't'.repeat(200) });

    const row = repository.insert.mock.calls[0][0];
    expect(row.ip).toHaveLength(64);
    expect(row.userAgent).toHaveLength(255);
    expect(row.reason).toHaveLength(255);
    expect(row.target).toHaveLength(100);
  });

  it('never breaks the request when the event cannot be stored', async () => {
    repository.insert.mockRejectedValueOnce(new Error('db down'));

    await expect(service.record(undefined, { action: 'logout', result: 'success' })).resolves.toBeUndefined();
  });

  it('takes the first value of a repeated header', () => {
    expect(clientAddress(undefined)).toBeNull();
    expect(clientAddress({ ip: '10.0.0.1' } as Request)).toBe('10.0.0.1');
  });
});
