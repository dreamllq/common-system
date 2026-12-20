import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ExemptFromPasswordChange } from 'src/common/decorators/exempt-from-password-change.decorator';
import { HighRisk } from 'src/common/decorators/high-risk.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { AUTH_ERROR_CODES, AuthSessionService } from '../session/auth-session.service';
import { loadAuthPolicy } from '../auth-policy';
import { ActiveUserGuard, CSRF_ERROR_CODE, CsrfGuard, PASSWORD_CHANGE_REQUIRED_CODE,
  PasswordChangeGuard,
  STEP_UP_REQUIRED_CODE,
  StepUpGuard,
  isFreshlyAuthenticated,
  type AuthenticatedRequest } from './request-guards';

const csrf = 'a'.repeat(32);

function createContext(request: Partial<AuthenticatedRequest>) {
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}

afterEach(() => {
  vi.useRealTimers();
});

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

class Routes {
  plain() {}

  @ExemptFromPasswordChange()
  exempt() {}

  @Public()
  open() {}
}

@ExemptFromPasswordChange()
class ExemptRoutes {
  self() {}
}

describe('PasswordChangeGuard', () => {
  const contextFor = (handler: () => unknown, klass: new () => unknown, request: Partial<AuthenticatedRequest>) =>
    ({
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => handler,
      getClass: () => klass
    }) as unknown as ExecutionContext;

  let audit: { record: Mock };
  let guard: PasswordChangeGuard;

  beforeEach(() => {
    audit = { record: vi.fn(async () => undefined) };
    guard = new PasswordChangeGuard(new Reflector(), audit as any);
  });

  it('ignores accounts without a pending password change', async () => {
    const request = { user: { id: 'u1', sessionId: 's1', authMode: 'cookie', mustChangePassword: false }, method: 'GET', path: '/api/users' };

    await expect(guard.canActivate(contextFor(Routes.prototype.plain, Routes, request as AuthenticatedRequest))).resolves.toBe(true);
    await expect(guard.canActivate(contextFor(Routes.prototype.plain, Routes, {} as AuthenticatedRequest))).resolves.toBe(true);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('holds back every other request until the password is changed', async () => {
    const request = { user: { id: 'u1', sessionId: 's1', authMode: 'cookie', mustChangePassword: true }, method: 'DELETE', path: '/api/users/u2' };

    const error = await guard.canActivate(contextFor(Routes.prototype.plain, Routes, request as AuthenticatedRequest)).catch(e => e);

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toEqual({ message: '请先修改密码后再继续操作', code: PASSWORD_CHANGE_REQUIRED_CODE });
    expect(audit.record).toHaveBeenCalledWith(
      request,
      expect.objectContaining({ action: 'access.denied', result: 'denied', userId: 'u1', sessionId: 's1', reason: 'password change pending', target: 'DELETE /api/users/u2' })
    );
  });

  it('still answers public routes, the routes that let the password be changed and class level exemptions', async () => {
    const request = { user: { id: 'u1', sessionId: 's1', authMode: 'cookie', mustChangePassword: true } } as AuthenticatedRequest;

    await expect(guard.canActivate(contextFor(Routes.prototype.open, Routes, request))).resolves.toBe(true);
    await expect(guard.canActivate(contextFor(Routes.prototype.exempt, Routes, request))).resolves.toBe(true);
    await expect(guard.canActivate(contextFor(ExemptRoutes.prototype.self, ExemptRoutes, request))).resolves.toBe(true);
    expect(audit.record).not.toHaveBeenCalled();
  });
});

@HighRisk()
class RiskyRoutes {
  change() {}
}

class MixedRoutes {
  ordinary() {}

  @HighRisk()
  remove() {}
}

describe('StepUpGuard', () => {
  const contextFor = (handler: () => unknown, klass: new () => unknown, request: Partial<AuthenticatedRequest>) =>
    ({
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => handler,
      getClass: () => klass
    }) as unknown as ExecutionContext;

  let audit: { record: Mock };
  let guard: StepUpGuard;

  const account = (authenticatedAt?: number) =>
    ({ user: { id: 'u1', sessionId: 's1', authMode: 'bearer' as const, mustChangePassword: false, authenticatedAt }, method: 'DELETE', path: '/api/users/u2' });

  beforeEach(() => {
    audit = { record: vi.fn(async () => undefined) };
    guard = new StepUpGuard(new Reflector(), audit as any, loadAuthPolicy({ NODE_ENV: 'test', LWS_AUTH_HIGH_RISK_WINDOW_SECONDS: '300' }));
  });

  it('judges a verification as fresh only inside the window and never without one', () => {
    expect(isFreshlyAuthenticated({ authenticatedAt: 1000 } as never, 300, 1000 + 299_999)).toBe(true);
    expect(isFreshlyAuthenticated({ authenticatedAt: 1000 } as never, 300, 1000 + 300_001)).toBe(false);
    expect(isFreshlyAuthenticated({ authenticatedAt: 0 } as never, 300, 5000)).toBe(false);
    expect(isFreshlyAuthenticated({} as never, 300, 5000)).toBe(false);
  });

  it('ignores routes that are not marked, even without a fresh verification', async () => {
    await expect(guard.canActivate(contextFor(MixedRoutes.prototype.ordinary, MixedRoutes, account(0)))).resolves.toBe(true);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('lets a high-risk route through right after the password was verified', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    try {
      await expect(guard.canActivate(contextFor(MixedRoutes.prototype.remove, MixedRoutes, account(1_000_000 - 60_000)))).resolves.toBe(true);
      await expect(guard.canActivate(contextFor(RiskyRoutes.prototype.change, RiskyRoutes, account(1_000_000 - 300_000)))).resolves.toBe(true);
      await expect(guard.canActivate(contextFor(RiskyRoutes.prototype.change, RiskyRoutes, account(1_000_000 - 300_001)))).rejects.toMatchObject({ status: 403 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('holds the request back with a dedicated code until the password is verified again', async () => {
    const request = account(0);

    const error = await guard.canActivate(contextFor(MixedRoutes.prototype.remove, MixedRoutes, request as AuthenticatedRequest)).catch(e => e);

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toEqual({ message: '请先验证身份', code: STEP_UP_REQUIRED_CODE });
    expect(audit.record).toHaveBeenCalledWith(
      request,
      expect.objectContaining({ action: 'access.denied', result: 'denied', userId: 'u1', sessionId: 's1', reason: 'step-up required', target: 'DELETE /api/users/u2' })
    );
  });

  it('is switched off by policy', async () => {
    const relaxed = new StepUpGuard(new Reflector(), audit as any, loadAuthPolicy({ LWS_AUTH_HIGH_RISK_REQUIRED: '0' }));

    await expect(relaxed.canActivate(contextFor(MixedRoutes.prototype.remove, MixedRoutes, account(0)))).resolves.toBe(true);
  });
});
