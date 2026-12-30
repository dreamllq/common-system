import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const DAY = 'Str0ng!pass8';

type ResourceRow = { id: string; key: string; name: string };
type RouteEntry = { method: string; path: string; highRisk: boolean; masksSensitiveFields: boolean };
type UserRow = { id: string; username: string; mobile: string | null };
type AuditEvent = { action: string; result: string; reason?: string | null; userId: string };

const newContext = () => request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });

const adminHeaders = async (admin: APIRequestContext) => ({
  'x-csrf-token': (await admin.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value ?? ''
});

const login = async (username: string, password: string) => {
  const anonymous = await newContext();
  const response = await anonymous.post('/api/auth/login', { data: { username, password } });
  const status = response.status();
  const token = ((await response.json()) as { data?: { access_token?: string } }).data?.access_token;
  await anonymous.dispose();
  expect(status).toBe(201);
  return token as string;
};

const resourceWith = async (admin: APIRequestContext, key: string) =>
  ((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(resource => resource.key === key)!;

const usersOf = async (context: APIRequestContext, headers: Record<string, string>) =>
  (await (await context.get('/api/users', { headers })).json()).data as UserRow[];

test.use({ storageState: authStateFile });

test.describe('@smoke', () => {
  test('phone numbers are masked unless the role holds the permission to see them', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const prefix = `e2e-mask-${stamp}-`;
    const read = await resourceWith(admin, 'users_read');
    const clear = await resourceWith(admin, 'sensitive_mobile');
    expect(clear).toMatchObject({ key: 'sensitive_mobile', source: 'code', module: 'sensitive' });

    const role = async (suffix: string, keys: ResourceRow[]) =>
      ((await (await admin.post('/api/roles', { headers, data: { name: `${prefix}${suffix}`, desc: '', resourceIds: keys.map(key => key.id) } })).json()).data) as { id: string };
    const maskedRole = await role('masked', [read]);
    const clearRole = await role('clear', [read, clear]);

    const staff = async (suffix: string, mobile: string, roleIds: string[]) => {
      const username = `${prefix}${suffix}`;
      expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: suffix, mobile, roleIds, mustChangePassword: false } })).status()).toBe(201);
      return { id: ((await usersOf(admin, headers)).find(user => user.username === username)!).id, username, token: await login(username, DAY) };
    };
    const target = await staff('目标', '13800001234', []);
    const masked = await staff('脱敏', '13900005678', [maskedRole.id]);
    const clearStaff = await staff('明文', '13700000000', [clearRole.id]);
    const maskedHeaders = { Authorization: `Bearer ${masked.token}` };
    const clearHeaders = { Authorization: `Bearer ${clearStaff.token}` };

    const seenByMasked = await usersOf(admin, maskedHeaders);
    expect(seenByMasked.find(user => user.id === target.id)!.mobile).toBe('138****1234');
    expect(seenByMasked.find(user => user.id === masked.id)!.mobile).toBe('13900005678');
    expect(seenByMasked.find(user => user.id === clearStaff.id)!.mobile).toBe('137****0000');
    expect(((await (await admin.get(`/api/users/${target.id}`, { headers: maskedHeaders })).json()).data as UserRow).mobile).toBe('138****1234');
    const page = (await (await admin.get('/api/users/page?pageNo=1&pageSize=100', { headers: maskedHeaders })).json()).data as { list: UserRow[] };
    expect(page.list.find(user => user.id === target.id)!.mobile).toBe('138****1234');

    expect((await usersOf(admin, clearHeaders)).find(user => user.id === target.id)!.mobile).toBe('13800001234');
    expect((await usersOf(admin, headers)).find(user => user.id === target.id)!.mobile).toBe('13800001234');
    const own = (await (await admin.get('/api/session/user', { headers: maskedHeaders })).json()).data as UserRow;
    expect(own.mobile).toBe('13900005678');

    const inventory = (await (await admin.get('/api/authz/routes')).json()).data.list as RouteEntry[];
    const entry = (method: string, path: string) => inventory.find(item => item.method === method && item.path === path)!;
    for (const path of ['/api/users', '/api/users/page', '/api/users/:id', '/api/mall/order/page']) {
      expect(entry('GET', path).masksSensitiveFields, path).toBe(true);
    }
    for (const [method, path] of [
      ['GET', '/api/session/user'],
      ['GET', '/api/roles'],
      ['PUT', '/api/users/:id']
    ]) {
      expect(entry(method, path).masksSensitiveFields, `${method} ${path}`).toBe(false);
    }

    for (const user of [target, masked, clearStaff]) {
      expect((await admin.delete(`/api/users/${user.id}`, { headers })).status()).toBe(200);
    }
    for (const id of [maskedRole.id, clearRole.id]) {
      expect((await admin.delete(`/api/roles/${id}`, { headers })).status()).toBe(200);
    }
    await admin.dispose();
  });

  test('a high-risk route insists on a recent password verification', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const prefix = `e2e-risk-${stamp}-`;
    const keys = [await resourceWith(admin, 'users_read'), await resourceWith(admin, 'users_delete')];
    const role = ((await (await admin.post('/api/roles', { headers, data: { name: `${prefix}role`, desc: '', resourceIds: keys.map(key => key.id) } })).json()).data) as { id: string };
    const create = async (suffix: string, roleIds: string[], mobile?: string) => {
      const username = `${prefix}${suffix}`;
      expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: suffix, roleIds, mobile, mustChangePassword: false } })).status()).toBe(201);
      return (await usersOf(admin, headers)).find(user => user.username === username)!;
    };
    const operator = await create('操作人', [role.id]);
    const victim = await create('待删除', [], '13800001234');
    const operatorHeaders = { Authorization: `Bearer ${await login(operator.username, DAY)}` };

    expect((await admin.delete(`/api/users/${victim.id}`, { headers: operatorHeaders })).status()).toBe(200);

    const code = ((await (await admin.get('/api/auth/authenticate', { headers: operatorHeaders })).json()).data) as string;
    const anonymous = await newContext();
    const codeLogin = await anonymous.post('/api/auth/loginByCode', { data: { code, system: 'console' } });
    expect(codeLogin.status()).toBe(201);
    const codedHeaders = { Authorization: `Bearer ${(await codeLogin.json()).data.access_token as string}` };
    await anonymous.dispose();

    const second = await create('第二个', [], '13900005678');
    const held = await admin.delete(`/api/users/${second.id}`, { headers: codedHeaders });
    expect(held.status()).toBe(403);
    expect(await held.json()).toMatchObject({ code: 11025, message: '请先验证身份' });
    expect((await usersOf(admin, headers)).some(user => user.id === second.id)).toBe(true);
    expect((await admin.get('/api/users', { headers: codedHeaders })).status()).toBe(200);

    const wrong = await admin.post('/api/auth/reauth', { headers: codedHeaders, data: { password: 'wrong-password' } });
    expect(wrong.status()).toBe(400);
    expect(await wrong.json()).toMatchObject({ code: 11026, message: '密码错误' });
    expect((await admin.delete(`/api/users/${second.id}`, { headers: codedHeaders })).status()).toBe(403);

    expect((await admin.post('/api/auth/reauth', { headers: codedHeaders, data: { password: DAY } })).status()).toBe(200);
    expect((await admin.delete(`/api/users/${second.id}`, { headers: codedHeaders })).status()).toBe(200);
    expect((await usersOf(admin, headers)).some(user => user.id === second.id)).toBe(false);

    const events = (await (await admin.get(`/api/audit/security?userId=${operator.id}&pageSize=200`)).json()).data.list as AuditEvent[];
    expect(events).toContainEqual(expect.objectContaining({ action: 'access.denied', result: 'denied', reason: 'step-up required' }));
    expect(events).toContainEqual(expect.objectContaining({ action: 'reauth.failure', result: 'failure', reason: 'wrong password' }));
    expect(events).toContainEqual(expect.objectContaining({ action: 'reauth.success', result: 'success' }));

    const inventory = (await (await admin.get('/api/authz/routes')).json()).data.list as RouteEntry[];
    const entry = (method: string, path: string) => inventory.find(item => item.method === method && item.path === path)!;
    for (const [method, path] of [
      ['DELETE', '/api/users/:id'],
      ['PUT', '/api/users/:id/password'],
      ['PUT', '/api/roles/:id'],
      ['DELETE', '/api/roles/:id'],
      ['POST', '/api/weixin/pay'],
      ['PUT', '/api/weixin/pay/:id'],
      ['DELETE', '/api/weixin/pay/:id']
    ]) {
      expect(entry(method, path).highRisk, `${method} ${path}`).toBe(true);
    }
    for (const [method, path] of [
      ['GET', '/api/users'],
      ['PUT', '/api/users/:id'],
      ['POST', '/api/roles']
    ]) {
      expect(entry(method, path).highRisk, `${method} ${path}`).toBe(false);
    }
    expect((await (await admin.get('/api/audit/security/catalog')).json()).data).toContainEqual({ action: 'reauth.success', label: '验证身份成功' });

    for (const id of [operator.id, victim.id]) {
      await admin.delete(`/api/users/${id}`, { headers }).catch(() => undefined);
    }
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });

  test('the console asks for the password, retries the refused request and finishes it', async ({ playwright, browser }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const username = `e2e-ui-risk-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: '待删除', roleIds: [], mustChangePassword: false } })).status()).toBe(201);
    const created = (await usersOf(admin, headers)).find(user => user.username === username)!;
    const code = ((await (await admin.get('/api/auth/authenticate')).json()).data) as string;

    const coded = await playwright.request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });
    expect((await coded.post('/api/auth/loginByCode', { headers: { 'x-auth-mode': 'cookie' }, data: { code, system: 'console' } })).status()).toBe(201);
    const storageState = await coded.storageState();
    await coded.dispose();

    const context = await browser.newContext({ storageState });
    const page = await context.newPage();
    await page.goto(`${e2eEnv.webBasePath}/sys/users`);
    const row = page.getByRole('row').filter({ hasText: username });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: '删除' }).click();
    await page.locator('.el-message-box').getByRole('button', { name: '删除' }).click();

    const dialog = page.getByRole('dialog', { name: '验证身份' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('这是一项高风险操作，请输入当前账号的密码确认是你本人')).toBeVisible();

    await dialog.getByLabel('密码', { exact: true }).fill('wrong-password');
    await dialog.getByRole('button', { name: '确认' }).click();
    await expect(page.getByText('密码错误')).toBeVisible();
    await expect(dialog).toBeVisible();
    expect((await usersOf(admin, headers)).some(user => user.id === created.id)).toBe(true);

    await dialog.getByLabel('密码', { exact: true }).fill(e2eEnv.adminPassword);
    await dialog.getByRole('button', { name: '确认' }).click();
    await expect(page.getByText('删除成功')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(row).toHaveCount(0);
    expect((await usersOf(admin, headers)).some(user => user.id === created.id)).toBe(false);

    await context.close();
    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(400);
    await admin.dispose();
  });
});
