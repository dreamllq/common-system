import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import {
  authExpiresAt,
  clearAuth,
  cookieAuthHeaders,
  csrfToken,
  ensureAuthenticated,
  hasLiveSession,
  isAuthEndpoint,
  isSafeMethod,
  markAuthenticated,
  markAuthenticatedFor,
  readCookie,
  refreshSession,
  setRefreshFetcher
} from './auth-session';

const NOW = Date.parse('2026-01-01T00:00:00Z');
const cookieValue = () => document.cookie;

function refreshResponse(status: number, body: unknown = { data: { expires_in: 900 } }) {
  return { ok: status < 400, status, json: async () => body } as unknown as Response;
}

describe('auth session hint', () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = 'lws_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the csrf token from the readable cookie only', () => {
    expect(csrfToken()).toBeUndefined();
    document.cookie = 'other=1';
    document.cookie = 'lws_csrf=abc%20456';
    expect(csrfToken()).toBe('abc 456');
    expect(readCookie('lws_csrf')).toBe('abc 456');
    expect(readCookie('missing')).toBeUndefined();
  });

  it('remembers only the expiry of the session, never a credential', () => {
    markAuthenticatedFor(900);

    expect(authExpiresAt()).toBe(NOW + 900 * 1000);
    expect(localStorage.getItem('lws_auth_expires_at')).toBe(String(NOW + 900 * 1000));
    expect(Object.values(localStorage).every(value => !String(value).includes('.'))).toBe(true);
    expect(cookieValue()).not.toContain('token');
  });

  it('knows whether the session is still live and whether a refresh is worth trying', () => {
    expect(hasLiveSession()).toBe(false);

    markAuthenticatedFor(900);
    expect(hasLiveSession()).toBe(true);

    vi.setSystemTime(NOW + 890 * 1000);
    expect(hasLiveSession()).toBe(false);
    expect(authExpiresAt()).not.toBeNull();

    clearAuth();
    expect(authExpiresAt()).toBeNull();
  });

  it('classifies requests for the interceptors', () => {
    expect(isAuthEndpoint('/api/auth/login')).toBe(true);
    expect(isAuthEndpoint('/api/auth/refresh')).toBe(true);
    expect(isAuthEndpoint('/api/users')).toBe(false);
    expect(isAuthEndpoint(undefined)).toBe(false);
    expect(isSafeMethod('GET')).toBe(true);
    expect(isSafeMethod('head')).toBe(true);
    expect(isSafeMethod('POST')).toBe(false);
    expect(cookieAuthHeaders()).toEqual({ 'x-auth-mode': 'cookie' });
  });
});

describe('session refresh', () => {
  let fetcher: Mock;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    fetcher = vi.fn();
    setRefreshFetcher(fetcher as any);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes with the session cookie and remembers the new expiry', async () => {
    fetcher.mockResolvedValue(refreshResponse(200));

    await expect(refreshSession()).resolves.toBe(true);

    expect(fetcher).toHaveBeenCalledWith('/api/auth/refresh', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'x-auth-mode': 'cookie' }
    });
    expect(authExpiresAt()).toBe(NOW + 900 * 1000);
  });

  it('shares one refresh between concurrent callers', async () => {
    let resolveRefresh: (value: Response) => void = () => undefined;
    fetcher.mockImplementation(() => new Promise<Response>(resolve => (resolveRefresh = resolve)));

    const first = refreshSession();
    const second = refreshSession();

    expect(fetcher).toHaveBeenCalledTimes(1);
    resolveRefresh(refreshResponse(200));

    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
  });

  it('reports a rejected or malformed refresh as a lost session', async () => {
    fetcher.mockResolvedValueOnce(refreshResponse(401));
    await expect(refreshSession()).resolves.toBe(false);

    fetcher.mockResolvedValueOnce(refreshResponse(200, { data: {} }));
    await expect(refreshSession()).resolves.toBe(false);

    fetcher.mockRejectedValueOnce(new TypeError('network down'));
    await expect(refreshSession()).resolves.toBe(false);
    expect(authExpiresAt()).toBeNull();
  });

  it('does not call the server while the session is live', async () => {
    markAuthenticatedFor(900);

    await expect(ensureAuthenticated()).resolves.toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not call the server for an anonymous visitor without a session hint', async () => {
    await expect(ensureAuthenticated()).resolves.toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('tries one refresh when storage was cleared but a session cookie is still around', async () => {
    document.cookie = 'lws_csrf=still-here';
    fetcher.mockResolvedValue(refreshResponse(200));

    await expect(ensureAuthenticated()).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(hasLiveSession()).toBe(true);
  });

  it('gives up after that one refresh when the cookie session is gone', async () => {
    document.cookie = 'lws_csrf=stale';
    fetcher.mockResolvedValue(refreshResponse(401));

    await expect(ensureAuthenticated()).resolves.toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('tries one refresh when the access token ran out', async () => {
    markAuthenticatedFor(900);
    vi.setSystemTime(NOW + 950 * 1000);
    fetcher.mockResolvedValue(refreshResponse(200));

    await expect(ensureAuthenticated()).resolves.toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(hasLiveSession()).toBe(true);
  });

  it('accepts the stored expiry as given', () => {
    markAuthenticated(1234.6);

    expect(authExpiresAt()).toBe(1235);
  });
});
