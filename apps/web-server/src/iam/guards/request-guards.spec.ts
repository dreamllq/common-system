import { ExecutionContext } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { AUTH_ERROR_CODES, AuthSessionService } from '../session/auth-session.service';
import { ActiveUserGuard, CSRF_ERROR_CODE, CsrfGuard, type AuthenticatedRequest } from './request-guards';

const csrf = 'a'.repeat(32);

function createContext(request: Partial<AuthenticatedRequest>) {
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}

describe('ActiveUserGuard', () => {
  let authSessionService: { assertAccountActive: Mock; authError: Mock };
  let guard: ActiveUserGuard;

  beforeEach(() => {
    authSessionService = {
      assertAccountActive: vi.fn().mockResolvedValue(true),
      authError: vi.fn((code: number) => new Error(`auth error ${code}`))
    };
    guard = new ActiveUserGuard(authSessionService as any);
  });

  it('lets anonymous and public requests through', async () => {
    await expect(guard.canActivate(createContext({}))).resolves.toBe(true);
    expect(authSessionService.assertAccountActive).not.toHaveBeenCalled();
  });

  it('checks the account behind an authenticated request', async () => {
    const request = { user: { id: 'u1', sessionId: 's1', authMode: 'bearer' } } as AuthenticatedRequest;

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
    expect(authSessionService.assertAccountActive).toHaveBeenCalledWith('u1', request);
  });

  it('rejects the request with the account disabled error once the account is not usable', async () => {
    authSessionService.assertAccountActive.mockResolvedValue(false);

    await expect(guard.canActivate(createContext({ user: { id: 'u1', sessionId: 's1', authMode: 'cookie' } } as AuthenticatedRequest))).rejects.toThrow(
      'auth error 11012'
    );
    expect(authSessionService.authError).toHaveBeenCalledWith(AUTH_ERROR_CODES.accountDisabled);
  });
});

describe('CsrfGuard', () => {
  let audit: { record: Mock };
  let guard: CsrfGuard;

  beforeEach(() => {
    audit = { record: vi.fn(async () => undefined) };
    guard = new CsrfGuard(audit as any);
  });

  const request = (overrides: Partial<AuthenticatedRequest>) =>
    ({
      method: 'POST',
      path: '/api/users',
      headers: { cookie: `lws_csrf=${csrf}` },
      user: { id: 'u1', sessionId: 's1', authMode: 'cookie' },
      ...overrides
    }) as AuthenticatedRequest;

  it('accepts a matching token sent back in the header', async () => {
    await expect(guard.canActivate(createContext(request({ headers: { cookie: `lws_csrf=${csrf}`, 'x-csrf-token': csrf } })))).resolves.toBe(true);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('ignores bearer clients, anonymous requests and safe methods', async () => {
    await expect(guard.canActivate(createContext(request({ user: { id: 'u1', sessionId: 's1', authMode: 'bearer' }, headers: {} })))).resolves.toBe(true);
    await expect(guard.canActivate(createContext(request({ user: undefined, headers: {} })))).resolves.toBe(true);
    await expect(guard.canActivate(createContext(request({ method: 'GET', headers: {} })))).resolves.toBe(true);
    await expect(guard.canActivate(createContext(request({ method: 'HEAD', headers: {} })))).resolves.toBe(true);
  });

  it.each([
    ['without a header', { headers: { cookie: `lws_csrf=${csrf}` } }],
    ['with a foreign header', { headers: { cookie: `lws_csrf=${csrf}`, 'x-csrf-token': 'b'.repeat(32) } }],
    ['without the cookie', { headers: { 'x-csrf-token': csrf } }]
  ])('rejects a browser mutation %s', async (_label, overrides) => {
    let status = 0;
    const error = await guard.canActivate(createContext(request(overrides))).catch(e => {
      status = e.getStatus();
      return e;
    });

    expect(status).toBe(403);
    expect(error.getResponse()).toEqual({ message: '请求来源校验失败', code: CSRF_ERROR_CODE });
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'access.denied', result: 'denied', userId: 'u1', reason: 'csrf', target: 'POST /api/users' })
    );
  });

  it('does not accept a token of a different length', async () => {
    await expect(
      guard.canActivate(createContext(request({ headers: { cookie: `lws_csrf=${csrf}`, 'x-csrf-token': csrf.slice(1) } })))
    ).rejects.toMatchObject({ status: 403 });
  });
});
