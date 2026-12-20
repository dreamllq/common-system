import { expect, request, test } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const STRONG = 'Str0ng!pass9';

const newContext = () => request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });

const bearerOf = async (username: string, password: string) => {
  const anonymous = await newContext();
  const login = await anonymous.post('/api/auth/login', { data: { username, password } });
  const token = (await login.json()).data.access_token as string;
  await anonymous.dispose();
  return { Authorization: `Bearer ${token}` };
};

test.use({ storageState: authStateFile });

test.describe('@smoke', () => {
  test('security events can be filtered and are only visible to auditors', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const stamp = Date.now();
    const outsider = `e2e-outsider-${stamp}`;

    const deniedLogin = await newContext();
    expect((await deniedLogin.post('/api/auth/login', { data: { username: outsider, password: 'wrong-password' } })).status()).toBe(401);
    await deniedLogin.dispose();

    const catalog = await admin.get('/api/audit/security/catalog');
    expect(catalog.status()).toBe(200);
    const labels = ((await catalog.json()).data as { action: string; label: string }[]);
    expect(labels).toContainEqual({ action: 'access.denied', label: '访问被拒绝' });

    const failures = await admin.get(`/api/audit/security?action=login.failure&userId=&pageSize=200`);
    const events = (await failures.json()).data.list as { target: string; reason: string; result: string; ip: string }[];
    expect(events.length).toBeGreaterThan(0);
    expect(events[0]).toMatchObject({ action: 'login.failure', result: 'failure' });
    expect(events.some(event => event.target === outsider && event.reason === 'unknown account')).toBe(true);

    const byResult = await admin.get('/api/audit/security?result=denied&pageSize=200');
    expect(((await byResult.json()).data.list as { result: string }[]).every(event => event.result === 'denied')).toBe(true);

    const anonymous = await newContext();
    expect((await anonymous.get('/api/audit/security')).status()).toBe(401);
    expect((await anonymous.get('/api/audit/requests')).status()).toBe(401);
    await Promise.all([admin.dispose(), anonymous.dispose()]);
  });

  test('a refused permission is answered with 403 and recorded with the missing permissions', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const stamp = Date.now();
    const headers = { 'x-csrf-token': (await admin.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value ?? '' };

    const role = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-nothing-${stamp}`, desc: 'no resources', resourceIds: [] } })).json()).data) as { id: string };
    const username = `e2e-reader-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: STRONG, nickName: 'reader', roleIds: [role.id], mustChangePassword: false } })).status()).toBe(201);
    const created = ((await (await admin.get('/api/users')).json()).data as { id: string; username: string }[]).find(user => user.username === username)!;
    const victim = ((await (await admin.get('/api/users')).json()).data as { id: string; username: string }[]).find(user => user.username === e2eEnv.adminUsername)!;

    const limited = await newContext();
    const bearer = await bearerOf(username, STRONG);
    const allowed = await limited.get('/api/session/user', { headers: bearer });
    expect(allowed.status()).toBe(200);
    const refused = await limited.delete(`/api/users/${victim.id}`, { headers: bearer });
    expect(refused.status()).toBe(403);
    expect(await refused.json()).toMatchObject({ code: 11016, message: '没有访问权限' });

    const events = (await (await admin.get(`/api/audit/security?action=access.denied&userId=${created.id}`)).json()).data.list as {
      reason: string;
      target: string;
      result: string;
      details: { required: string[] };
    }[];
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ result: 'denied', target: `DELETE /api/users/${victim.id}`, reason: 'missing permission: users_delete', details: { required: ['users_delete'] } });

    const requests = (await (await admin.get(`/api/audit/requests?userId=${created.id}&method=GET&path=/api/session`)).json()).data.list as { method: string; path: string }[];
    expect(requests.length).toBe(0);

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    await Promise.all([admin.dispose(), limited.dispose()]);
  });

  test('the audit page lists security events and request logs', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/sys/audit`);

    await expect(page.getByRole('tab', { name: '安全事件' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('columnheader', { name: '事件' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: '登录成功' }).first()).toBeVisible();

    await page.getByRole('tab', { name: '写操作记录' }).click();
    await expect(page.getByRole('columnheader', { name: '路径' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: '/api/auth/login' }).first()).toBeVisible();
  });
});
