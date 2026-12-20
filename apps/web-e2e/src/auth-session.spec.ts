import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { e2eEnv, serverEnv } from './config/env';

const ACCESS_COOKIE = 'lws_access_token';
const REFRESH_COOKIE = 'lws_refresh_token';
const CSRF_COOKIE = 'lws_csrf';
const REFRESH_PATH = '/api/auth/refresh';
const LOGIN = { username: e2eEnv.adminUsername, password: e2eEnv.adminPassword };
const cookieMode = { 'x-auth-mode': 'cookie' };
const ACCESS_TOKEN_TTL = Number(serverEnv.LWS_AUTH_ACCESS_TOKEN_TTL_SECONDS);

const newContext = (extraHTTPHeaders: Record<string, string> = {}) => request.newContext({ baseURL: e2eEnv.apiUrl, extraHTTPHeaders });

const cookieLogin = (api: APIRequestContext, credentials: { username: string; password: string } = LOGIN) =>
  api.post('/api/auth/login', { headers: cookieMode, data: credentials });

const cookieValue = async (api: APIRequestContext, name: string) => (await api.storageState()).cookies.find(cookie => cookie.name === name)?.value;

const setCookies = (response: Awaited<ReturnType<APIRequestContext['post']>>) =>
  response.headersArray().filter(header => header.name.toLowerCase() === 'set-cookie').map(header => header.value);

const me = (api: APIRequestContext) => api.get('/api/session/user');

test.describe('@smoke', () => {
  test('browser sessions live in httpOnly cookies and are protected against csrf', async () => {
    const api = await newContext();
    expect((await me(api)).status()).toBe(401);

    const login = await cookieLogin(api);
    const body = (await login.json()).data;

    expect(login.status()).toBe(201);
    expect(body).toEqual({ expires_in: ACCESS_TOKEN_TTL });
    expect(setCookies(login).some(cookie => cookie.startsWith(`${ACCESS_COOKIE}=`) && /HttpOnly/i.test(cookie))).toBe(true);
    expect(setCookies(login).some(cookie => cookie.startsWith(`${REFRESH_COOKIE}=`) && /HttpOnly/i.test(cookie) && /Path=\/api\/auth/i.test(cookie))).toBe(true);
    expect(setCookies(login).some(cookie => cookie.startsWith(`${CSRF_COOKIE}=`) && !/HttpOnly/i.test(cookie))).toBe(true);
    expect((await me(api)).status()).toBe(200);

    const userId = (await (await me(api)).json()).data.id as string;
    const profile = { roleIds: [], username: e2eEnv.adminUsername, nickName: e2eEnv.adminNickName };
    const forged = await api.put(`/api/users/${userId}`, { data: profile });

    expect(forged.status()).toBe(403);
    expect(await forged.json()).toMatchObject({ code: 11013 });

    const legit = await api.put(`/api/users/${userId}`, { headers: { 'x-csrf-token': (await cookieValue(api, CSRF_COOKIE))! }, data: profile });
    expect(legit.status()).toBe(200);

    await api.dispose();
  });

  test('the refresh token rotates, tolerates one replay and is revoked on reuse', async () => {
    const api = await newContext();
    await cookieLogin(api);
    const first = (await cookieValue(api, REFRESH_COOKIE))!;
    await api.post(REFRESH_PATH, { headers: cookieMode });
    const second = (await cookieValue(api, REFRESH_COOKIE))!;
    await api.post(REFRESH_PATH, { headers: cookieMode });
    const third = (await cookieValue(api, REFRESH_COOKIE))!;

    expect(new Set([first, second, third]).size).toBe(3);
    expect(setCookies(await api.post(REFRESH_PATH, { headers: cookieMode })).some(cookie => cookie.startsWith(`${ACCESS_COOKIE}=`))).toBe(true);

    const immediateReplay = await newContext({ Cookie: `${REFRESH_COOKIE}=${third}` });
    expect((await immediateReplay.post(REFRESH_PATH, { headers: cookieMode })).status()).toBe(201);

    const staleReplay = await newContext({ Cookie: `${REFRESH_COOKIE}=${first}` });
    const rejected = await staleReplay.post(REFRESH_PATH, { headers: cookieMode });

    expect(rejected.status()).toBe(401);
    expect(await rejected.json()).toMatchObject({ code: 11011 });
    expect((await me(api)).status()).toBe(401);

    await Promise.all([api.dispose(), immediateReplay.dispose(), staleReplay.dispose()]);
  });

  test('logging out ends the session on the server', async () => {
    const api = await newContext();
    await cookieLogin(api);

    const logout = await api.post('/api/auth/logout', { headers: { 'x-csrf-token': (await cookieValue(api, CSRF_COOKIE))! } });

    expect(logout.status()).toBe(200);
    expect((await me(api)).status()).toBe(401);
    expect(await cookieValue(api, ACCESS_COOKIE)).toBeUndefined();
    expect(await cookieValue(api, REFRESH_COOKIE)).toBeUndefined();
    const forged = await newContext({ Cookie: `${REFRESH_COOKIE}=forged` });
    expect((await forged.post(REFRESH_PATH, { headers: cookieMode })).status()).toBe(401);
    await forged.dispose();
    await api.dispose();
  });

  test('a disabled account loses its sessions and cannot log back in', async () => {
    const admin = await newContext();
    await cookieLogin(admin);
    const adminHeaders = { 'x-csrf-token': (await cookieValue(admin, CSRF_COOKIE))! };
    const username = `e2e-disabled-${Date.now()}`;
    const password = 'Disabled@12345';
    expect((await admin.post('/api/users', { headers: adminHeaders, data: { username, password, nickName: '待停用', roleIds: [], mustChangePassword: false } })).status()).toBe(201);
    const created = ((await (await admin.get('/api/users')).json()).data as { id: string; username: string }[]).find(user => user.username === username)!;

    const user = await newContext();
    expect((await cookieLogin(user, { username, password })).status()).toBe(201);
    expect((await me(user)).status()).toBe(200);

    const profile = { roleIds: [], username, nickName: '待停用' };
    const disable = await admin.put(`/api/users/${created.id}`, { headers: adminHeaders, data: { ...profile, isActive: false } });

    expect(disable.status()).toBe(200);
    const rejected = await me(user);
    expect(rejected.status()).toBe(401);
    expect(await rejected.json()).toMatchObject({ code: 11012 });
    const again = await cookieLogin(user, { username, password });
    expect(again.status()).toBe(401);
    expect(await again.json()).toMatchObject({ code: 11012 });

    await admin.put(`/api/users/${created.id}`, { headers: adminHeaders, data: { ...profile, isActive: true } });
    expect((await cookieLogin(user, { username, password })).status()).toBe(201);
    expect((await admin.delete(`/api/users/${created.id}`, { headers: adminHeaders })).status()).toBe(200);
    await Promise.all([admin.dispose(), user.dispose()]);
  });

  test('token clients keep the bearer flow and gain a refresh token', async () => {
    const anonymous = await newContext();
    const login = await anonymous.post('/api/auth/login', { data: LOGIN });
    const issued = (await login.json()).data as { access_token: string; refresh_token: string; expires_in: number };

    expect(login.status()).toBe(201);
    expect(issued.expires_in).toBe(12 * 60 * 60);
    expect(issued.expires_in).toBeGreaterThan(ACCESS_TOKEN_TTL);
    expect(issued.access_token.split('.')).toHaveLength(3);

    const bearer = await newContext({ Authorization: `Bearer ${issued.access_token}` });
    expect((await me(bearer)).status()).toBe(200);

    const refreshed = await anonymous.post(REFRESH_PATH, { data: { refresh_token: issued.refresh_token } });
    const renewed = (await refreshed.json()).data as { access_token: string; refresh_token: string };

    expect(refreshed.status()).toBe(201);
    expect(renewed.refresh_token).not.toBe(issued.refresh_token);
    expect((await me(bearer)).status()).toBe(200);

    const stale = await anonymous.post(REFRESH_PATH, { data: { refresh_token: issued.refresh_token } });
    expect(stale.status()).toBe(201);

    expect((await anonymous.post('/api/auth/logout', { headers: { Authorization: `Bearer ${renewed.access_token}` } })).status()).toBe(200);
    expect((await me(bearer)).status()).toBe(401);
    expect((await anonymous.post(REFRESH_PATH, { data: { refresh_token: renewed.refresh_token } })).status()).toBe(401);
    await Promise.all([anonymous.dispose(), bearer.dispose()]);
  });
});
