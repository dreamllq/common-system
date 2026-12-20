import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { e2eEnv, loginProtection, serverEnv } from './config/env';

const LOGIN = { username: e2eEnv.adminUsername, password: e2eEnv.adminPassword };
const cookieMode = { 'x-auth-mode': 'cookie' };
const STRONG = 'Str0ng!pass9';

const newContext = (extraHTTPHeaders: Record<string, string> = {}) => request.newContext({ baseURL: e2eEnv.apiUrl, extraHTTPHeaders });

const passwordLogin = (api: APIRequestContext, username: string, password: string) =>
  api.post('/api/auth/login', { data: { username, password } });

const adminContext = async () => {
  const admin = await newContext();
  await admin.post('/api/auth/login', { headers: cookieMode, data: LOGIN });
  const csrf = (await admin.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value ?? '';
  return { admin, headers: { 'x-csrf-token': csrf } };
};

const createUser = async (admin: APIRequestContext, headers: Record<string, string>, username: string, password: string) => {
  const created = await admin.post('/api/users', { headers, data: { username, password, nickName: username, roleIds: [], mustChangePassword: false } });
  expect(created.status()).toBe(201);
  const id = ((await (await admin.get('/api/users')).json()).data as { id: string; username: string }[]).find(user => user.username === username)!.id;
  return id;
};

test.describe('@smoke', () => {
  test('passwords have to follow the policy', async () => {
    const { admin, headers } = await adminContext();
    const stamp = Date.now();

    const short = await admin.post('/api/users', { headers, data: { username: `e2e-short-${stamp}`, password: 'Sh0r!t', nickName: 'short', roleIds: [] } });
    expect(short.status()).toBe(400);
    expect(await short.json()).toMatchObject({ code: 11020 });
    expect((await short.json()).message).toContain('至少 8 位');

    const similar = await admin.post('/api/users', {
      headers,
      data: { username: `e2e-self${stamp}`, password: `X9!e2e-self${stamp}`, nickName: 'self', roleIds: [] }
    });
    expect(similar.status()).toBe(400);
    expect((await similar.json()).message).toContain('不能包含用户名');

    const id = await createUser(admin, headers, `e2e-policy-${stamp}`, STRONG);
    expect((await admin.delete(`/api/users/${id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });

  test('a password cannot be reused while it is still in the history', async () => {
    const { admin, headers } = await adminContext();
    const username = `e2e-history-${Date.now()}`;
    const id = await createUser(admin, headers, username, STRONG);

    const user = await newContext();
    const bearer = { Authorization: `Bearer ${(await (await passwordLogin(user, username, STRONG)).json()).data.access_token}` };

    const reused = await user.post('/api/users/bindUsernameSession', { headers: bearer, data: { username, password: STRONG } });
    expect(reused.status()).toBe(400);
    expect(await reused.json()).toMatchObject({ code: 11021 });

    const weak = await user.post('/api/users/bindUsernameSession', { headers: bearer, data: { username, password: `${username}abc` } });
    expect(weak.status()).toBe(400);
    expect(await weak.json()).toMatchObject({ code: 11020 });

    const changed = await user.post('/api/users/bindUsernameSession', { headers: bearer, data: { username, password: 'An0ther!pass' } });
    expect(changed.status()).toBe(201);

    expect((await passwordLogin(user, username, STRONG)).status()).toBe(401);
    expect((await passwordLogin(user, username, 'An0ther!pass')).status()).toBe(201);
    expect((await admin.delete(`/api/users/${id}`, { headers })).status()).toBe(200);
    await Promise.all([admin.dispose(), user.dispose()]);
  });

  test('an account is locked after too many wrong passwords and unlocks by itself', async ({ page }) => {
    const { admin, headers } = await adminContext();
    const username = `e2e-lock-${Date.now()}`;
    const id = await createUser(admin, headers, username, STRONG);
    const attacker = await newContext();

    for (let attempt = 1; attempt < loginProtection.maxFailures; attempt += 1) {
      expect((await passwordLogin(attacker, username, 'wrong-password')).status()).toBe(401);
    }
    const fifth = await passwordLogin(attacker, username, 'wrong-password');
    expect(fifth.status()).toBe(429);
    expect(await fifth.json()).toMatchObject({ code: 11014 });
    const { retryAfterSeconds } = (await fifth.json()) as { retryAfterSeconds: number };
    expect(Number(serverEnv.LWS_AUTH_LOGIN_LOCK_SECONDS) - retryAfterSeconds).toBeLessThan(2);

    expect((await passwordLogin(attacker, username, STRONG)).status()).toBe(429);

    await page.goto(`${e2eEnv.webBasePath}/login`);
    await page.getByRole('textbox', { name: '用户名', exact: true }).fill(username);
    await page.getByLabel('密码', { exact: true }).fill(STRONG);
    await page.getByRole('button', { name: '确认' }).click();
    await expect(page.getByText('失败次数过多，账号已锁定')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${e2eEnv.webBasePath}/login`));

    await page.waitForTimeout((Number(serverEnv.LWS_AUTH_LOGIN_LOCK_SECONDS) + 1) * 1000);
    expect((await passwordLogin(attacker, username, STRONG)).status()).toBe(201);
    expect((await admin.delete(`/api/users/${id}`, { headers })).status()).toBe(200);
    await Promise.all([admin.dispose(), attacker.dispose()]);
  });

  test('a successful login resets the failure counter', async () => {
    const { admin, headers } = await adminContext();
    const username = `e2e-reset-${Date.now()}`;
    const id = await createUser(admin, headers, username, STRONG);
    const user = await newContext();

    for (let attempt = 1; attempt < loginProtection.maxFailures; attempt += 1) {
      await passwordLogin(user, username, 'wrong-password');
    }
    expect((await passwordLogin(user, username, STRONG)).status()).toBe(201);
    await passwordLogin(user, username, 'wrong-password');
    await passwordLogin(user, username, 'wrong-password');
    await passwordLogin(user, username, 'wrong-password');

    expect((await passwordLogin(user, username, STRONG)).status()).toBe(201);
    expect((await admin.delete(`/api/users/${id}`, { headers })).status()).toBe(200);
    await Promise.all([admin.dispose(), user.dispose()]);
  });
});
