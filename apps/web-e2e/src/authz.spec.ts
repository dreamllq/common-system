import { expect, request, test } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const STRONG = 'Str0ng!pass9';

type RouteEntry = { method: string; path: string; declaration: string; permissions: string[] };
type ResourceRow = { id: string; key: string; name: string; module: string | null; source: string };
type UserRow = { id: string; username: string };

const newContext = () => request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });

const bearerOf = async (username: string, password: string) => {
  const anonymous = await newContext();
  const login = await anonymous.post('/api/auth/login', { data: { username, password } });
  const token = (await login.json()).data.access_token as string;
  await anonymous.dispose();
  return { Authorization: `Bearer ${token}` };
};

const csrfHeaders = async (admin: Awaited<ReturnType<typeof request.newContext>>) => ({
  'x-csrf-token': (await admin.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value ?? ''
});

const denied = async (response: Awaited<ReturnType<typeof request.newContext.prototype.get>>, code: number) => {
  expect(response.status()).toBe(403);
  expect(await response.json()).toMatchObject({ code, message: code === 11016 ? '没有访问权限' : '接口未登记访问权限' });
};

const FIELD_PERMISSIONS = ['sensitive_mobile'];

test.use({ storageState: authStateFile });

test.describe('@smoke', () => {
  test('every route declares how it may be accessed', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const inventory = (await (await admin.get('/api/authz/routes')).json()).data as { list: RouteEntry[]; undeclared: number };
    const find = (method: string, path: string) => inventory.list.find(entry => entry.method === method && entry.path === path)!;
    const count = (declaration: string) => inventory.list.filter(entry => entry.declaration === declaration).length;

    expect(inventory.list.length).toBeGreaterThan(200);
    expect(inventory.undeclared).toBe(0);
    expect(inventory.list.some(entry => entry.declaration === 'undeclared')).toBe(false);
    expect(count('public')).toBeGreaterThan(0);
    expect(count('authenticated-only')).toBeGreaterThan(0);
    expect(count('permission')).toBeGreaterThan(100);
    expect(inventory.list.every(entry => entry.path.startsWith('/api/'))).toBe(true);

    expect(find('POST', '/api/auth/login')).toMatchObject({ declaration: 'public', permissions: [] });
    expect(find('GET', '/api/session/user')).toMatchObject({ declaration: 'authenticated-only', permissions: [] });
    expect(find('GET', '/api/address/getAll/session')).toMatchObject({ declaration: 'authenticated-only', permissions: [] });
    expect(find('GET', '/api/mall/shop')).toMatchObject({ declaration: 'permission', permissions: ['mall_read'] });
    expect(find('POST', '/api/mall/shop')).toMatchObject({ declaration: 'permission', permissions: ['mall_write'] });
    expect(find('DELETE', '/api/mall/shop/:id')).toMatchObject({ declaration: 'permission', permissions: ['mall_delete'] });
    expect(find('GET', '/api/authz/routes')).toMatchObject({ declaration: 'permission', permissions: ['audit_read'] });

    const anonymous = await newContext();
    expect((await anonymous.get('/api/authz/routes')).status()).toBe(401);
    await Promise.all([admin.dispose(), anonymous.dispose()]);
  });

  test('the permission catalogue covers every key declared in code', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await csrfHeaders(admin);
    const inventory = (await (await admin.get('/api/authz/routes')).json()).data as { list: RouteEntry[] };
    const declared = [...new Set(inventory.list.flatMap(entry => entry.permissions))];
    const declaredInCode = [...new Set([...declared, ...FIELD_PERMISSIONS])];

    const catalogue = (await (await admin.get('/api/authz/permissions')).json()).data as ResourceRow[];
    expect(declared.length).toBeGreaterThan(10);
    for (const key of declaredInCode) {
      const row = catalogue.find(item => item.key === key);
      expect(row, key).toBeDefined();
      expect(row, key).toMatchObject({ source: 'code', module: key.slice(0, key.indexOf('_')) });
      expect(row!.name, key).not.toBe(key);
    }
    expect([...catalogue].map(row => row.key)).toEqual([...catalogue].map(row => row.key).sort());

    const sync = await admin.post('/api/authz/permissions/sync', { headers });
    expect(sync.status()).toBe(200);
    expect((await sync.json()).data).toEqual({ declared: declaredInCode.length, added: 0, stale: 0 });

    const stamp = Date.now();
    const created = await admin.post('/api/resources', { headers, data: { key: `e2e_manual_${stamp}`, name: `e2e-manual-${stamp}`, desc: '' } });
    expect(created.status()).toBe(201);
    const after = (await (await admin.get('/api/authz/permissions')).json()).data as ResourceRow[];
    const manual = after.find(row => row.key === `e2e_manual_${stamp}`)!;
    expect(manual).toMatchObject({ name: `e2e-manual-${stamp}`, module: 'e2e', source: 'manual' });
    expect((await admin.delete(`/api/resources/${manual.id}`, { headers })).status()).toBe(200);

    await admin.dispose();
  });

  test('a read only role cannot write on the controller it may read', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await csrfHeaders(admin);
    const stamp = Date.now();
    const read = ((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(row => row.key === 'mall_read')!;
    const role = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-mall-reader-${stamp}`, desc: 'mall_read', resourceIds: [read.id] } })).json()).data) as { id: string };
    const username = `e2e-mall-reader-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: STRONG, nickName: 'reader', roleIds: [role.id], mustChangePassword: false } })).status()).toBe(201);
    const created = ((await (await admin.get('/api/users')).json()).data as UserRow[]).find(user => user.username === username)!;

    const reader = await newContext();
    const bearer = await bearerOf(username, STRONG);

    const list = await reader.get('/api/mall/shop', { headers: bearer });
    expect(list.status()).toBe(200);
    await denied(await reader.post('/api/mall/shop', { headers: bearer, data: { name: 'smuggled shop' } }), 11016);
    await denied(await reader.delete('/api/mall/shop/not-an-id', { headers: bearer }), 11016);
    await denied(await reader.get('/api/users', { headers: bearer }), 11016);
    await denied(await reader.get('/api/authz/routes', { headers: bearer }), 11016);
    expect((await reader.get('/api/session/user', { headers: bearer })).status()).toBe(200);

    const events = (await (await admin.get(`/api/audit/security?action=access.denied&userId=${created.id}`)).json()).data.list as {
      target: string;
      reason: string;
      details: { route: string };
    }[];
    const refused = events.filter(event => event.reason.startsWith('missing permission: mall_')).map(event => `${event.target} | ${event.details.route}`);
    expect(refused.sort()).toEqual(['DELETE /api/mall/shop/not-an-id | DELETE /api/mall/shop/:id', 'POST /api/mall/shop | POST /api/mall/shop'].sort());

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    await Promise.all([admin.dispose(), reader.dispose()]);
  });

  test('role changes take effect without waiting for the permission cache to expire', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await csrfHeaders(admin);
    const stamp = Date.now();
    const read = ((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(row => row.key === 'users_read')!;
    const nothing = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-nothing-${stamp}`, desc: 'no resources', resourceIds: [] } })).json()).data) as { id: string };
    const readerRole = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-reader-${stamp}`, desc: 'users_read', resourceIds: [read.id] } })).json()).data) as { id: string };
    const username = `e2e-reader-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: STRONG, nickName: 'reader', roleIds: [nothing.id], mustChangePassword: false } })).status()).toBe(201);
    const created = ((await (await admin.get('/api/users')).json()).data as UserRow[]).find(user => user.username === username)!;

    const reader = await newContext();
    const bearer = await bearerOf(username, STRONG);

    await denied(await reader.get('/api/users', { headers: bearer }), 11016);

    const assign = await admin.put(`/api/users/${created.id}`, { headers, data: { roleIds: [readerRole.id], username, nickName: 'reader' } });
    expect(assign.status()).toBe(200);
    expect((await reader.get('/api/users', { headers: bearer })).status()).toBe(200);

    const revoke = await admin.put(`/api/roles/${readerRole.id}`, { headers, data: { desc: 'no resources', resourceIds: [] } });
    expect(revoke.status()).toBe(200);
    await denied(await reader.get('/api/users', { headers: bearer }), 11016);

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    for (const id of [readerRole.id, nothing.id]) {
      expect((await admin.delete(`/api/roles/${id}`, { headers })).status()).toBe(200);
    }
    await Promise.all([admin.dispose(), reader.dispose()]);
  });

  test('permissions declared in code cannot be deleted or renamed', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await csrfHeaders(admin);
    const declared = ((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(row => row.key === 'users_read')!;

    const remove = await admin.delete(`/api/resources/${declared.id}`, { headers });
    expect(remove.status()).toBe(400);
    expect(await remove.json()).toMatchObject({ message: '代码声明的权限不能删除' });
    const rename = await admin.put(`/api/resources/${declared.id}`, { headers, data: { key: 'members_read', desc: '' } });
    expect(rename.status()).toBe(400);
    expect(await rename.json()).toMatchObject({ message: '代码声明的权限不能修改 key' });

    const relabel = await admin.put(`/api/resources/${declared.id}`, { headers, data: { key: 'users_read', desc: '用户管理-查询' } });
    expect(relabel.status()).toBe(200);
    expect(((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(row => row.key === 'users_read')).toMatchObject({ id: declared.id, desc: '用户管理-查询', source: 'code' });

    await admin.dispose();
  });

  test('the resource page tells code declared permissions apart from manual ones', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/sys/resources`);

    await expect(page.getByRole('columnheader', { name: '来源' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: '模块' })).toBeVisible();
    await expect(page.getByText('代码声明').first()).toBeVisible();
    const rows = page.locator('.el-table__body tr');
    const keys = await rows.locator('td:nth-child(1) .resource-cell__key').allTextContents();
    const modules = await rows.locator('td:nth-child(2)').allTextContents();
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((key, index) => modules[index].trim() === key.split('_')[0])).toBe(true);
  });
});
