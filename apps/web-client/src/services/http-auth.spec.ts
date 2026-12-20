import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { AuthorizationError, HttpError, InterfaceError } from './error-definition';
import { businessErrorOf, installHttpAuth } from './http-auth';
import { authExpiresAt, clearAuth, csrfToken, refreshSession } from './auth-session';
import { requestReauth } from './step-up';

vi.mock('./auth-session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./auth-session')>()),
  authExpiresAt: vi.fn(),
  clearAuth: vi.fn(),
  csrfToken: vi.fn(),
  refreshSession: vi.fn()
}));

vi.mock('./step-up', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./step-up')>()),
  requestReauth: vi.fn()
}));

type Reply = { status: number; data?: unknown };
type Handler = (config: InternalAxiosRequestConfig, call: number) => Reply | Promise<Reply>;

function createInstance(handler: Handler) {
  let calls = 0;
  const seen: InternalAxiosRequestConfig[] = [];
  const instance = axios.create({
    adapter: async config => {
      calls += 1;
      seen.push(config);
      const reply = await handler(config, calls);
      const response = { data: reply.data, status: reply.status, statusText: '', headers: {}, config };
      if (reply.status >= 200 && reply.status < 300) {
        return response;
      }
      throw new AxiosError(`Request failed with status code ${reply.status}`, 'ERR_BAD_REQUEST', config, undefined, response);
    }
  });
  return { instance, seen, calls: () => calls };
}

const ok = (data: unknown = { code: 200, data: {} }): Reply => ({ status: 200, data });

describe('installHttpAuth', () => {
  let instance: AxiosInstance;

  beforeEach(() => {
    vi.mocked(authExpiresAt).mockReturnValue(null);
    vi.mocked(clearAuth).mockReset();
    vi.mocked(csrfToken).mockReturnValue(undefined);
    vi.mocked(refreshSession).mockReset();
    vi.mocked(requestReauth).mockReset();
  });

  const setup = (handler: Handler) => {
    const created = createInstance(handler);
    installHttpAuth(created.instance);
    return created;
  };

  it('sends cookies along with every request', () => {
    const { instance: created } = setup(() => ok());

    expect(created.defaults.withCredentials).toBe(true);
  });

  it('adds the csrf token to every mutation including logout, but never to reads', async () => {
    vi.mocked(csrfToken).mockReturnValue('csrf-1');
    const { instance: created, seen } = setup(() => ok());

    await created.post('/api/users', {});
    await created.get('/api/users');
    await created.post('/api/auth/login', {});
    await created.delete('/api/users/u1');

    expect(seen.map(config => config.headers.get('x-csrf-token'))).toEqual(['csrf-1', undefined, 'csrf-1', 'csrf-1']);
  });

  it('leaves the header out when no csrf cookie exists', async () => {
    const { instance: created, seen } = setup(() => ok());

    await created.post('/api/users', {});

    expect(seen[0].headers.get('x-csrf-token')).toBeUndefined();
  });

  it('refreshes the session before a request when the access token is about to expire', async () => {
    vi.mocked(authExpiresAt).mockReturnValue(Date.now() + 10_000);
    vi.mocked(refreshSession).mockResolvedValue(true);
    const { instance: created, calls } = setup(() => ok());

    await created.get('/api/users');

    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(calls()).toBe(1);
    await created.post('/api/auth/refresh', {});
    expect(refreshSession).toHaveBeenCalledTimes(1);
  });

  it('retries a request once after the access token ran out mid-session', async () => {
    vi.mocked(refreshSession).mockResolvedValue(true);
    const { instance: created, calls } = setup((_config, call) => (call === 1 ? { status: 401 } : ok({ code: 200, data: { id: 'u1' } })));

    await expect(created.get('/api/session/user')).resolves.toMatchObject({ data: { code: 200, data: { id: 'u1' } } });
    expect(calls()).toBe(2);
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(clearAuth).not.toHaveBeenCalled();
  });

  it('gives up and clears the session when the refresh is refused', async () => {
    vi.mocked(refreshSession).mockResolvedValue(false);
    const { instance: created, calls } = setup(() => ({ status: 401 }));

    await expect(created.get('/api/session/user')).rejects.toBeInstanceOf(AuthorizationError);
    expect(calls()).toBe(1);
    expect(clearAuth).toHaveBeenCalledTimes(1);
  });

  it('surfaces the reason the server gives for a refused login', async () => {
    const { instance: created } = setup(() => ({ status: 429, data: { code: 11014, message: '失败次数过多，账号已锁定，请 15 分钟后再试' } }));

    await expect(created.post('/api/auth/login', {})).rejects.toMatchObject({ name: 'Error', message: '失败次数过多，账号已锁定，请 15 分钟后再试', code: 11014 });
  });

  it('names a disabled account on a protected endpoint and still ends the session', async () => {
    vi.mocked(refreshSession).mockResolvedValue(false);
    const { instance: created } = setup(() => ({ status: 401, data: { code: 11012, message: '账号已停用' } }));

    const error = await created.get('/api/session/user').catch(e => e);

    expect(error).toBeInstanceOf(AuthorizationError);
    expect(error.message).toBe('账号已停用');
    expect(clearAuth).toHaveBeenCalledTimes(1);
  });

  it('falls back to the status based messages when the body carries no business code', async () => {
    const { instance: created } = setup(() => ({ status: 401, data: { code: 401, message: 'Unauthorized' } }));

    await expect(created.post('/api/auth/login', {})).rejects.toMatchObject({ message: '登录过期' });
    expect(businessErrorOf({ response: { status: 403, data: { code: 403, message: 'Forbidden' } } } as AxiosError)).toBeNull();
    expect(businessErrorOf({ response: { status: 500, data: '<html>' } } as AxiosError)).toBeNull();
    expect(businessErrorOf({ response: { status: 400, data: { code: 'x', message: 'm' } } } as AxiosError)).toBeNull();
  });

  it('never retries a second time', async () => {
    vi.mocked(refreshSession).mockResolvedValue(true);
    const { instance: created, calls } = setup(() => ({ status: 401 }));

    await expect(created.get('/api/session/user')).rejects.toBeInstanceOf(AuthorizationError);
    expect(calls()).toBe(2);
    expect(refreshSession).toHaveBeenCalledTimes(1);
  });

  it('asks for the password again when a high-risk request is refused and retries it once it was verified', async () => {
    vi.mocked(csrfToken).mockReturnValue('csrf-1');
    vi.mocked(requestReauth).mockResolvedValue(true);
    const { instance: created, seen, calls } = setup((_config, call) =>
      call === 1 ? { status: 403, data: { code: 11025, message: '请先验证身份' } } : ok({ code: 200, data: null })
    );

    await expect(created.delete('/api/users/u2')).resolves.toMatchObject({ data: { code: 200, data: null } });

    expect(calls()).toBe(2);
    expect(requestReauth).toHaveBeenCalledTimes(1);
    expect(seen[1].headers.get('x-csrf-token')).toBe('csrf-1');
    expect(seen[1].url).toBe('/api/users/u2');
  });

  it('gives up with the server message when the password was not verified', async () => {
    vi.mocked(requestReauth).mockResolvedValue(false);
    const { instance: created, calls } = setup(() => ({ status: 403, data: { code: 11025, message: '请先验证身份' } }));

    await expect(created.delete('/api/users/u2')).rejects.toMatchObject({ message: '请先验证身份', code: 11025 });

    expect(calls()).toBe(1);
  });

  it('never asks for the password twice for the same request', async () => {
    vi.mocked(requestReauth).mockResolvedValue(true);
    const { instance: created, calls } = setup(() => ({ status: 403, data: { code: 11025, message: '请先验证身份' } }));

    await expect(created.delete('/api/users/u2')).rejects.toMatchObject({ code: 11025 });

    expect(requestReauth).toHaveBeenCalledTimes(1);
    expect(calls()).toBe(2);
  });

  it('turns a rejected login into an authorization error without touching the session', async () => {
    const { instance: created, calls } = setup(() => ({ status: 401 }));

    await expect(created.post('/api/auth/login', {})).rejects.toBeInstanceOf(AuthorizationError);
    expect(calls()).toBe(1);
    expect(refreshSession).not.toHaveBeenCalled();
    expect(clearAuth).not.toHaveBeenCalled();
  });

  it('maps the remaining failures', async () => {
    vi.mocked(refreshSession).mockResolvedValue(true);
    const forbidden = setup(() => ({ status: 403 }));
    await expect(forbidden.instance.post('/api/users', {})).rejects.toBeInstanceOf(HttpError);
    await expect(forbidden.instance.post('/api/users', {})).rejects.toMatchObject({ status: 403 });

    const timeout = setup(config => Promise.reject(new AxiosError('timeout of 1000ms exceeded', 'ECONNABORTED', config)));
    const error = await timeout.instance.get('/api/slow').catch(e => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error.status).toBe(-1);
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('raises business errors and leaves blob downloads untouched', async () => {
    const { instance: created } = setup(config =>
      config.responseType === 'blob' ? { status: 200, data: { code: 500 } } : { status: 200, data: { code: 10001, msg: '业务失败' } }
    );

    await expect(created.post('/api/weixin', {})).rejects.toBeInstanceOf(InterfaceError);
    await expect(created.get('/api/file/export', { responseType: 'blob' })).resolves.toMatchObject({ data: { code: 500 } });
  });
});
