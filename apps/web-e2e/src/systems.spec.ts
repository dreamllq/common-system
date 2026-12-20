import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const DAY = 'Str0ng!pass8';

type ResourceRow = { id: string; key: string };
type SystemRow = { id: string; code: string; name: string; kind: string; isActive: boolean; builtin: boolean };
type UserRow = { id: string; username: string; systems: { code: string }[] };
type AuditEvent = { action: string; details: { system?: string } | null };

const newContext = () => request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });

const adminHeaders = async (admin: APIRequestContext) => ({
  'x-csrf-token': (await admin.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value ?? ''
});

const loginAttempt = async (data: Record<string, unknown>) => {
  const anonymous = await newContext();
  const response = await anonymous.post('/api/auth/login', { data });
  const status = response.status();
  const body = (await response.json()) as { data?: { access_token?: string }; code?: number; message?: string };
  await anonymous.dispose();
  return { status, token: body.data?.access_token, code: body.code, message: body.message };
};

const resourceWith = async (admin: APIRequestContext, key: string) =>
  ((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(resource => resource.key === key)!;

const usersOf = async (admin: APIRequestContext) => (await (await admin.get('/api/users')).json()).data as UserRow[];

const codes = (systems: { code: string }[]) => systems.map(system => system.code);

test.use({ storageState: authStateFile });

test.describe('@smoke', () => {
  test('systems are registered, switched and deleted under the system permissions', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const code = `crm-${stamp}`;

    const listed = (await (await admin.get('/api/authz/systems')).json()).data as SystemRow[];
    expect(codes(listed)).toEqual(expect.arrayContaining(['console', 'client']));
    expect(listed.find(system => system.code === 'console')).toMatchObject({ kind: 'console', builtin: true, isActive: true });
    expect(listed.find(system => system.code === 'client')).toMatchObject({ kind: 'client', builtin: true, isActive: true });

    const created = await admin.post('/api/authz/systems', { headers, data: { code, name: 'CRM', kind: 'external', desc: '销售系统' } });
    expect(created.status()).toBe(201);
    const crm = (await created.json()).data as SystemRow;
    expect(crm).toMatchObject({ code, name: 'CRM', kind: 'external', isActive: true, builtin: false, desc: '销售系统' });

    for (const [label, data, message] of [
      ['duplicate', { code, name: 'again', kind: 'external' }, '已存在'],
      ['builtin kind', { code: `portal-${stamp}`, name: 'p', kind: 'console' }, '只能新增外部系统'],
      ['bad code', { code: 'Bad Code', name: 'b', kind: 'external' }, undefined]
    ] as [string, Record<string, unknown>, string | undefined][]) {
      const refused = await admin.post('/api/authz/systems', { headers, data });
      expect(refused.status(), label).toBe(400);
      if (message) {
        expect(await refused.json(), label).toMatchObject({ message: expect.stringContaining(message) });
      }
    }

    const console_ = listed.find(system => system.code === 'console')!;
    const consoleOff = await admin.put(`/api/authz/systems/${console_.id}`, { headers, data: { isActive: false } });
    expect(consoleOff.status()).toBe(400);
    expect(await consoleOff.json()).toMatchObject({ message: '控制台不能停用' });
    expect((await admin.delete(`/api/authz/systems/${console_.id}`, { headers })).status()).toBe(403);

    expect((await admin.put(`/api/authz/systems/${crm.id}`, { headers, data: { name: 'CRM 系统', desc: '改过' } })).status()).toBe(200);
    expect(((await (await admin.get('/api/authz/systems')).json()).data as SystemRow[]).find(system => system.id === crm.id)).toMatchObject({ name: 'CRM 系统', desc: '改过' });

    const read = await resourceWith(admin, 'users_read');
    const systemRead = await resourceWith(admin, 'system_read');
    const limitedRole = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-sys-limited-${stamp}`, desc: '', resourceIds: [read.id, systemRead.id] } })).json()).data) as { id: string };
    const noneRole = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-sys-none-${stamp}`, desc: '', resourceIds: [read.id] } })).json()).data) as { id: string };
    const username = `e2e-sys-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: 'sys', roleIds: [limitedRole.id], mustChangePassword: false } })).status()).toBe(201);
    const staff = (await usersOf(admin)).find(user => user.username === username)!;
    expect(codes(staff.systems)).toEqual(['console', 'client']);

    const limited = await loginAttempt({ username, password: DAY });
    const limitedHeaders = { Authorization: `Bearer ${limited.token}` };
    expect(codes(((await (await admin.get('/api/authz/systems/mine', { headers: limitedHeaders })).json()).data as SystemRow[]))).toEqual(['console', 'client']);
    expect((await admin.get('/api/authz/systems', { headers: limitedHeaders })).status()).toBe(200);
    expect(((await (await admin.put(`/api/users/${staff.id}`, { headers, data: { roleIds: [noneRole.id], username, nickName: 'sys' } })).json()).data as UserRow).systems).toBeUndefined();
    expect((await admin.get('/api/authz/systems', { headers: limitedHeaders })).status()).toBe(403);
    expect((await (await newContext()).get('/api/authz/systems/mine')).status()).toBe(401);

    expect((await admin.delete(`/api/users/${staff.id}`, { headers })).status()).toBe(200);
    for (const id of [limitedRole.id, noneRole.id]) {
      expect((await admin.delete(`/api/roles/${id}`, { headers })).status()).toBe(200);
    }

    const foreignRole = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-sys-role-${stamp}`, desc: '', resourceIds: [read.id], system: code } })).json()).data) as { id: string; system: { code: string } };
    expect(foreignRole.system.code).toBe(code);
    const inUse = await admin.delete(`/api/authz/systems/${crm.id}`, { headers });
    expect(inUse.status()).toBe(400);
    expect(await inUse.json()).toMatchObject({ message: '仍有角色属于这个系统，请先改掉角色的归属' });
    const badRole = await admin.post('/api/roles', { headers, data: { name: `e2e-sys-bad-${stamp}`, desc: '', resourceIds: [read.id], system: 'no-such-system' } });
    expect(badRole.status()).toBe(400);
    expect(await badRole.json()).toMatchObject({ message: '系统不存在或已停用：no-such-system' });
    expect((await admin.put(`/api/roles/${foreignRole.id}`, { headers, data: { desc: '', resourceIds: [read.id], system: null } })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${foreignRole.id}`, { headers })).status()).toBe(200);

    expect((await admin.delete(`/api/authz/systems/${crm.id}`, { headers })).status()).toBe(200);
    expect(codes(((await (await admin.get('/api/authz/systems')).json()).data as SystemRow[])).includes(code)).toBe(false);
    await admin.dispose();
  });

  test('a login is bound to one system the account is granted and console routes refuse the others', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const read = await resourceWith(admin, 'users_read');
    const role = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-login-sys-${stamp}`, desc: '', resourceIds: [read.id] } })).json()).data) as { id: string };
    const username = `e2e-login-sys-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: 'sys', roleIds: [role.id], mustChangePassword: false } })).status()).toBe(201);
    const staff = (await usersOf(admin)).find(user => user.username === username)!;

    const consoleLogin = await loginAttempt({ username, password: DAY });
    expect(consoleLogin.status).toBe(201);
    const events = (await (await admin.get(`/api/audit/security?action=login.success&userId=${staff.id}`)).json()).data.list as AuditEvent[];
    expect(events[0].details?.system).toBe('console');
    expect((await admin.get('/api/users', { headers: { Authorization: `Bearer ${consoleLogin.token}` } })).status()).toBe(200);

    const clientLogin = await loginAttempt({ username, password: DAY, system: 'client' });
    expect(clientLogin.status).toBe(201);
    const clientHeaders = { Authorization: `Bearer ${clientLogin.token}` };
    const refused = await admin.get('/api/users', { headers: clientHeaders });
    expect(refused.status()).toBe(403);
    expect(await refused.json()).toMatchObject({ code: 11028, message: '该接口属于控制台，请从控制台登录' });
    expect((await admin.get('/api/session/user', { headers: clientHeaders })).status()).toBe(200);

    const notGranted = await loginAttempt({ username, password: DAY, system: 'no-such-system' });
    expect(notGranted.status).toBe(403);
    expect(notGranted).toMatchObject({ code: 11027, message: '账号无权访问系统「no-such-system」' });

    const crm = (await (await admin.post('/api/authz/systems', { headers, data: { code: `erp-${stamp}`, name: 'ERP', kind: 'external' } })).json()).data as SystemRow;
    expect((await admin.put(`/api/users/${staff.id}`, { headers, data: { roleIds: [role.id], username, nickName: 'sys', systemCodes: ['console', crm.code] } })).status()).toBe(200);
    expect(codes((await usersOf(admin)).find(user => user.id === staff.id)!.systems).sort()).toEqual(['console', crm.code].sort());
    const erpLogin = await loginAttempt({ username, password: DAY, system: crm.code });
    expect(erpLogin.status).toBe(201);
    expect((await admin.get('/api/users', { headers: { Authorization: `Bearer ${erpLogin.token}` } })).status()).toBe(403);
    expect(codes(((await (await admin.get('/api/authz/systems/mine', { headers: { Authorization: `Bearer ${erpLogin.token}` } })).json()).data as SystemRow[])).sort()).toEqual(['console', crm.code].sort());
    const backToClient = await loginAttempt({ username, password: DAY, system: 'client' });
    expect(backToClient.status).toBe(403);
    expect(backToClient.code).toBe(11027);

    expect((await admin.put(`/api/authz/systems/${crm.id}`, { headers, data: { isActive: false } })).status()).toBe(200);
    const intoDisabled = await loginAttempt({ username, password: DAY, system: crm.code });
    expect(intoDisabled.status).toBe(403);
    expect(codes(((await (await admin.get('/api/authz/systems/mine', { headers: { Authorization: `Bearer ${erpLogin.token}` } })).json()).data as SystemRow[]))).toEqual(['console']);
    const assignDisabled = await admin.put(`/api/users/${staff.id}`, { headers, data: { roleIds: [role.id], username, nickName: 'sys', systemCodes: [crm.code] } });
    expect(assignDisabled.status()).toBe(400);

    expect((await admin.put(`/api/users/${staff.id}`, { headers, data: { roleIds: [role.id], username, nickName: 'sys', systemCodes: [] } })).status()).toBe(200);
    const nowhere = await loginAttempt({ username, password: DAY });
    expect(nowhere.status).toBe(403);
    expect(nowhere).toMatchObject({ code: 11027, message: '账号没有可以登录的系统，请联系管理员授权' });

    expect((await admin.delete(`/api/users/${staff.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    await admin.put(`/api/authz/systems/${crm.id}`, { headers, data: { isActive: true } });
    expect((await admin.delete(`/api/authz/systems/${crm.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });

  test('a customer is let into the client only and a role of another system grants nothing on console routes', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const read = await resourceWith(admin, 'users_read');
    const crm = (await (await admin.post('/api/authz/systems', { headers, data: { code: `hr-${stamp}`, name: 'HR', kind: 'external' } })).json()).data as SystemRow;
    const foreignRole = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-foreign-${stamp}`, desc: '', resourceIds: [read.id], system: crm.code } })).json()).data) as { id: string };
    const username = `e2e-cust-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: 'c', roleIds: [], kind: 'customer' } })).status()).toBe(201);
    const customer = (await usersOf(admin)).find(user => user.username === username)!;
    expect(codes(customer.systems)).toEqual(['client']);

    const customerLogin = await loginAttempt({ username, password: DAY });
    expect(customerLogin.status).toBe(201);
    const events = (await (await admin.get(`/api/audit/security?action=login.success&userId=${customer.id}`)).json()).data.list as AuditEvent[];
    expect(events[0].details?.system).toBe('client');
    const consoleAttempt = await loginAttempt({ username, password: DAY, system: 'console' });
    expect(consoleAttempt.status).toBe(403);
    expect(consoleAttempt.code).toBe(11027);

    const staffName = `e2e-foreign-user-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username: staffName, password: DAY, nickName: 'f', roleIds: [foreignRole.id], systemCodes: ['console'], mustChangePassword: false } })).status()).toBe(201);
    const staff = (await usersOf(admin)).find(user => user.username === staffName)!;
    const staffLogin = await loginAttempt({ username: staffName, password: DAY });
    const staffHeaders = { Authorization: `Bearer ${staffLogin.token}` };
    const missing = await admin.get('/api/users', { headers: staffHeaders });
    expect(missing.status()).toBe(403);
    expect(await missing.json()).toMatchObject({ code: 11016, message: '没有访问权限' });
    const explained = (await (await admin.get(`/api/authz/explain?permission=users_read&userId=${staff.id}`)).json()).data as { allowed: boolean; roles: { roleName: string; granted: boolean; allowed: boolean }[] };
    expect(explained.allowed).toBe(false);
    expect(explained.roles[0]).toMatchObject({ granted: true, allowed: false });

    expect((await admin.put(`/api/roles/${foreignRole.id}`, { headers, data: { desc: '', resourceIds: [read.id], system: 'console' } })).status()).toBe(200);
    expect((await admin.get('/api/users', { headers: staffHeaders })).status()).toBe(200);

    for (const id of [customer.id, staff.id]) {
      expect((await admin.delete(`/api/users/${id}`, { headers })).status()).toBe(200);
    }
    expect((await admin.delete(`/api/roles/${foreignRole.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/authz/systems/${crm.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });

  test('the console registers a system and shows which systems an account and a role belong to', async ({ playwright, page }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const code = `ui-sys-${stamp}`;
    const read = await resourceWith(admin, 'users_read');
    const role = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-ui-sys-role-${stamp}`, desc: '', resourceIds: [read.id] } })).json()).data) as { id: string };
    const username = `e2e-ui-sys-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: '界面系统', roleIds: [role.id], mustChangePassword: false } })).status()).toBe(201);
    const created = (await usersOf(admin)).find(user => user.username === username)!;

    await page.goto(`${e2eEnv.webBasePath}/sys/system`);
    await expect(page.getByRole('columnheader', { name: '系统代码' })).toBeVisible();
    const consoleRow = page.getByRole('row').filter({ hasText: 'console' });
    await expect(consoleRow).toBeVisible();
    await expect(consoleRow.getByText('控制台').first()).toBeVisible();
    await expect(consoleRow.getByRole('button', { name: '删除' })).toHaveCount(0);
    await expect(page.getByRole('row').filter({ hasText: 'client' }).getByText('客户端').first()).toBeVisible();

    await page.getByRole('button', { name: '登记外部系统' }).click();
    const add = page.getByRole('dialog', { name: '登记外部系统' });
    await add.getByLabel('系统代码').fill(code);
    await add.getByLabel('系统名称').fill('界面登记的系统');
    await add.getByRole('button', { name: '确认' }).click();
    const row = page.getByRole('row').filter({ hasText: code });
    await expect(row).toBeVisible();
    await expect(row.getByText('外部系统')).toBeVisible();

    await row.getByRole('button', { name: '编辑' }).click();
    const edit = page.getByRole('dialog', { name: '编辑系统' });
    await edit.getByLabel('系统名称').fill('界面改过的系统');
    await edit.getByRole('button', { name: '确认' }).click();
    await expect(page.getByRole('row').filter({ hasText: code }).getByText('界面改过的系统')).toBeVisible();

    await page.goto(`${e2eEnv.webBasePath}/sys/users`);
    const userRow = page.getByRole('row').filter({ hasText: username });
    await userRow.getByRole('button', { name: '编辑' }).click();
    const userDialog = page.getByRole('dialog', { name: '编辑' });
    await expect(userDialog.getByText('可登录系统')).toBeVisible();
    await expect(userDialog.locator('.el-form-item').filter({ hasText: '可登录系统' }).getByText('控制台', { exact: true })).toBeVisible();
    await expect(userDialog.locator('.el-form-item').filter({ hasText: '可登录系统' }).getByText('客户端', { exact: true })).toBeVisible();
    await userDialog.getByRole('button', { name: '取消' }).click();

    await page.goto(`${e2eEnv.webBasePath}/sys/roles`);
    await page.getByRole('row').filter({ hasText: `e2e-ui-sys-role-${stamp}` }).getByRole('button', { name: '编辑' }).click();
    const roleDialog = page.getByRole('dialog', { name: '编辑' });
    await expect(roleDialog.getByText('所属系统')).toBeVisible();
    await expect(roleDialog.locator('.el-form-item').filter({ hasText: '所属系统' }).getByText('控制台', { exact: true })).toBeVisible();
    await roleDialog.getByRole('button', { name: '取消' }).click();

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    const systems = (await (await admin.get('/api/authz/systems')).json()).data as SystemRow[];
    expect((await admin.delete(`/api/authz/systems/${systems.find(system => system.code === code)!.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });
});
