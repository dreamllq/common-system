import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const STRONG = 'Str0ng!pass9';

type ResourceRow = { id: string; key: string };
type RoleRow = { id: string; conditions: Record<string, unknown> | null; scope: Record<string, unknown> | null; rules: { resource: { key: string }; conditions: Record<string, unknown> | null; scope: Record<string, unknown> | null }[] };
type Explanation = { allowed: boolean; super: boolean; scope: Record<string, unknown>; roles: { roleName: string; granted: boolean; allowed: boolean; failures: { dimension: string; reason: string }[] }[] };

const newContext = () => request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });

const adminHeaders = async (admin: APIRequestContext) => ({
  'x-csrf-token': (await admin.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value ?? ''
});

const bearerOf = async (username: string, password: string) => {
  const anonymous = await newContext();
  const response = await anonymous.post('/api/auth/login', { data: { username, password } });
  const status = response.status();
  const token = ((await response.json()) as { data?: { access_token?: string } }).data?.access_token;
  await anonymous.dispose();
  expect(status).toBe(201);
  return { Authorization: `Bearer ${token as string}` };
};

const resourceWith = async (admin: APIRequestContext, key: string) =>
  ((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(resource => resource.key === key)!;

const usersOf = async (admin: APIRequestContext) =>
  ((await (await admin.get('/api/users')).json()).data as { id: string; username: string }[]);

const WEEKDAYS: Record<string, [number, string]> = {
  Mon: [1, '周一'],
  Tue: [2, '周二'],
  Wed: [3, '周三'],
  Thu: [4, '周四'],
  Fri: [5, '周五'],
  Sat: [6, '周六'],
  Sun: [7, '周日']
};

/** A window on a day that is not today in the server's time zone, so it never matches "now". */
const neverDay = () => {
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', weekday: 'short' }).format(new Date());
  return WEEKDAYS[weekday][0] % 7 === 0 ? 2 : WEEKDAYS[weekday][0] % 7 + 2;
};
const neverLabel = () => Object.values(WEEKDAYS).find(([day]) => day === neverDay())![1];

const NEVER: Record<string, unknown> = { time: { windows: [{ days: [neverDay()], from: '00:00', to: '00:01' }] } };
const ALWAYS: Record<string, unknown> = { time: { windows: [{ from: '00:00', to: '00:00' }] } };

const createRole = async (admin: APIRequestContext, headers: Record<string, string>, data: Record<string, unknown>) => {
  const response = await admin.post('/api/roles', { headers, data });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).data as { id: string };
};

const createUser = async (admin: APIRequestContext, headers: Record<string, string>, username: string, roleIds: string[]) => {
  expect((await admin.post('/api/users', { headers, data: { username, password: STRONG, nickName: username, roleIds, mustChangePassword: false } })).status()).toBe(201);
  return (await usersOf(admin)).find(user => user.username === username)!;
};

test.use({ storageState: authStateFile });

test.describe('@smoke', () => {
  test('a role is held back by its conditions outside their window and a grant rule can lift or narrow one permission', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const read = await resourceWith(admin, 'mall_read');
    const write = await resourceWith(admin, 'mall_write');
    const roleName = `e2e-abac-${stamp}`;
    const role = await createRole(admin, headers, { name: roleName, desc: '', resourceIds: [read.id, write.id], conditions: NEVER });
    const username = `e2e-abac-${stamp}`;
    const created = await createUser(admin, headers, username, [role.id]);
    const user = await newContext();
    const bearer = await bearerOf(username, STRONG);

    const stored = (await (await admin.get(`/api/roles/${role.id}`)).json()).data as RoleRow;
    expect(stored).toMatchObject({ conditions: NEVER, scope: null, rules: [] });

    const heldBack = await user.get('/api/mall/shop', { headers: bearer });
    expect(heldBack.status()).toBe(403);
    const body = (await heldBack.json()) as { code: number; message: string; details: { reason: string } };
    expect(body).toMatchObject({ code: 11023, message: '不满足角色的访问条件' });
    expect(body.details.reason).toContain(`${roleName}（访问时段：仅允许`);
    expect((await user.post('/api/mall/shop', { headers: bearer, data: { name: 'x' } })).status()).toBe(403);

    const events = (await (await admin.get(`/api/audit/security?action=access.denied&userId=${created.id}`)).json()).data.list as { reason: string; details: { blocked: { role: string; permission: string; failures: { dimension: string }[] }[] } }[];
    expect(events).toContainEqual(
      expect.objectContaining({
        reason: expect.stringMatching(new RegExp(`^role conditions failed: ${roleName}（访问时段：仅允许 ${neverLabel()} 00:00-00:01（Asia/Shanghai），当前 `)),
        details: {
          required: ['mall_read'],
          route: 'GET /api/mall/shop',
          blocked: [expect.objectContaining({ role: roleName, permission: 'mall_read', failures: [expect.objectContaining({ dimension: 'time' })] })]
        }
      })
    );
    expect(events.some(event => event.details.blocked[0].permission === 'mall_write')).toBe(true);

    expect((await admin.put(`/api/roles/${role.id}`, { headers, data: { desc: '', resourceIds: [read.id, write.id], conditions: ALWAYS } })).status()).toBe(200);
    expect((await user.get('/api/mall/shop', { headers: bearer })).status()).toBe(200);

    expect(
      (await admin.put(`/api/roles/${role.id}`, {
        headers,
        data: { desc: '', resourceIds: [read.id, write.id], conditions: null, rules: [{ resourceKey: 'mall_write', conditions: { ip: { allow: ['10.0.0.0/8'] } }, scope: { dept: 'self' } }] }
      })).status()
    ).toBe(200);
    expect((await user.get('/api/mall/shop', { headers: bearer })).status()).toBe(200);
    const narrowed = await user.post('/api/mall/shop', { headers: bearer, data: { name: 'x' } });
    expect(narrowed.status()).toBe(403);
    expect(((await narrowed.json()) as { details: { reason: string } }).details.reason).toContain('来源网络：来源地址 127.0.0.1 不在允许的网段内');
    const spoofed = await user.post('/api/mall/shop', { headers: { ...bearer, 'x-forwarded-for': '10.9.9.9' }, data: { name: 'x' } });
    expect(spoofed.status()).toBe(403);
    expect(((await spoofed.json()) as { details: { reason: string } }).details.reason).toContain('来源地址 127.0.0.1');
    const narrowedRole = (await (await admin.get(`/api/roles/${role.id}`)).json()).data as RoleRow;
    expect(narrowedRole.rules).toMatchObject([{ resource: { key: 'mall_write' }, conditions: { ip: { allow: ['10.0.0.0/8'] } }, scope: { dept: 'self' } }]);

    expect(
      (await admin.put(`/api/roles/${role.id}`, {
        headers,
        data: { desc: '', resourceIds: [read.id, write.id], conditions: NEVER, rules: [{ resourceKey: 'mall_read', conditions: { time: null } }] }
      })).status()
    ).toBe(200);
    expect((await user.get('/api/mall/shop', { headers: bearer })).status()).toBe(200);
    expect((await user.post('/api/mall/shop', { headers: bearer, data: { name: 'x' } })).status()).toBe(403);

    const dropped = await admin.put(`/api/roles/${role.id}`, { headers, data: { desc: '', resourceIds: [read.id] } });
    expect(dropped.status()).toBe(200);
    expect(((await dropped.json()).data as RoleRow).rules).toMatchObject([{ resource: { key: 'mall_read' }, conditions: { time: null }, scope: null }]);

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    await Promise.all([admin.dispose(), user.dispose()]);
  });

  test('a rule may only narrow a permission the role holds and every address and clock has to be well formed', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const read = await resourceWith(admin, 'mall_read');
    const deleteUsers = await resourceWith(admin, 'users_delete');

    const foreign = await admin.post('/api/roles', { headers, data: { name: `e2e-rule-foreign-${stamp}`, desc: '', resourceIds: [read.id], rules: [{ resourceKey: 'users_delete' }] } });
    expect(foreign.status()).toBe(400);
    expect(await foreign.json()).toMatchObject({ message: '权限 users_delete 不在该角色的权限列表中，不能为它单独设置规则' });

    const unknown = await admin.post('/api/roles', { headers, data: { name: `e2e-rule-unknown-${stamp}`, desc: '', resourceIds: [read.id], rules: [{ resourceKey: 'no_such_permission' }] } });
    expect(unknown.status()).toBe(400);
    expect(await unknown.json()).toMatchObject({ message: '权限 no_such_permission 不存在' });

    for (const [name, conditions] of [
      ['clock', { time: { windows: [{ from: '9:00', to: '18:00' }] } }],
      ['zone', { time: { windows: [{ from: '09:00', to: '18:00' }], timeZone: 'Mars/Olympus' } }],
      ['network', { ip: { allow: ['10.0.0.0/33'] } }],
      ['dimension', { device: 'trusted' }]
    ] as [string, Record<string, unknown>][]) {
      const refused = await admin.post('/api/roles', { headers, data: { name: `e2e-rule-${name}-${stamp}`, desc: '', resourceIds: [read.id], conditions } });
      expect(refused.status(), name).toBe(400);
      expect((await refused.json()).code, name).toBe(400);
    }

    const role = await createRole(admin, headers, { name: `e2e-rule-valid-${stamp}`, desc: '', resourceIds: [read.id, deleteUsers.id] });
    const kept = await admin.put(`/api/roles/${role.id}`, { headers, data: { desc: 'kept', resourceIds: [read.id] } });
    expect(kept.status()).toBe(200);

    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });

  test('a second role without conditions lets the account through and the explanation names what held the other one back', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const read = await resourceWith(admin, 'mall_read');
    const strict = await createRole(admin, headers, { name: `e2e-strict-${stamp}`, desc: '', resourceIds: [read.id], conditions: { ip: { allow: ['10.0.0.0/8'] } } });
    const relaxed = await createRole(admin, headers, { name: `ee-relaxed-${stamp}`, desc: '', resourceIds: [read.id], scope: { dept: 'self' } });
    const alone = await createUser(admin, headers, `e2e-alone-${stamp}`, [strict.id]);
    const both = await createUser(admin, headers, `e2e-both-${stamp}`, [strict.id, relaxed.id]);
    const aloneUser = await newContext();
    const bothUser = await newContext();
    const aloneBearer = await bearerOf(`e2e-alone-${stamp}`, STRONG);
    const bothBearer = await bearerOf(`e2e-both-${stamp}`, STRONG);

    expect((await aloneUser.get('/api/mall/shop', { headers: aloneBearer })).status()).toBe(403);
    expect((await bothUser.get('/api/mall/shop', { headers: bothBearer })).status()).toBe(200);

    const explained = (await (await admin.get(`/api/authz/explain?permission=mall_read&userId=${alone.id}`)).json()).data as Explanation;
    expect(explained).toMatchObject({ userId: alone.id, permission: 'mall_read', allowed: false, super: false, scope: { selfOnly: true } });
    expect(explained.roles).toEqual([
      {
        roleId: strict.id,
        roleName: `e2e-strict-${stamp}`,
        granted: true,
        conditions: { ip: { allow: ['10.0.0.0/8'] } },
        scope: { dept: 'all' },
        allowed: false,
        failures: [{ dimension: 'ip', reason: '来源地址 127.0.0.1 不在允许的网段内' }]
      }
    ]);

    const rescued = (await (await admin.get(`/api/authz/explain?permission=mall_read&userId=${both.id}`)).json()).data as Explanation;
    expect(rescued).toMatchObject({ allowed: true, scope: { selfOnly: true, ownDept: false, deptIds: [] } });
    expect(rescued.roles.map(role => role.allowed).sort()).toEqual([false, true]);

    expect((await (await admin.get(`/api/authz/explain?permission=users_delete&userId=${both.id}`)).json()).data).toMatchObject({ allowed: false, roles: [{ granted: false }, { granted: false }] });
    const superAdmin = ((await (await admin.get('/api/users')).json()).data as { id: string; username: string }[]).find(user => user.username === e2eEnv.adminUsername)!;
    expect((await (await admin.get(`/api/authz/explain?permission=anything&userId=${superAdmin.id}`)).json()).data).toMatchObject({ allowed: true, super: true, roles: [] });

    const own = (await (await aloneUser.get('/api/authz/explain?permission=mall_read', { headers: aloneBearer })).json()).data as Explanation;
    expect(own).toMatchObject({ userId: alone.id, allowed: false, context: { timeZone: 'Asia/Shanghai', system: 'console' } });
    const other = await aloneUser.get(`/api/authz/explain?permission=mall_read&userId=${both.id}`, { headers: aloneBearer });
    expect(other.status()).toBe(403);
    expect(await other.json()).toMatchObject({ code: 11016 });
    expect((await (await newContext()).get('/api/authz/explain?permission=mall_read')).status()).toBe(401);

    for (const name of [`e2e-alone-${stamp}`, `e2e-both-${stamp}`]) {
      expect((await admin.delete(`/api/users/${(await usersOf(admin)).find(user => user.username === name)!.id}`, { headers })).status()).toBe(200);
    }
    for (const id of [strict.id, relaxed.id]) {
      expect((await admin.delete(`/api/roles/${id}`, { headers })).status()).toBe(200);
    }
    await Promise.all([admin.dispose(), aloneUser.dispose(), bothUser.dispose()]);
  });

  test('the data range of a role is stored with it and names real departments', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const read = await resourceWith(admin, 'mall_read');
    const root = (await (await admin.post('/api/department', { headers, data: { name: `e2e-scope-${stamp}` } })).json()).data as { id: string };

    const empty = await admin.post('/api/roles', { headers, data: { name: `e2e-scope-empty-${stamp}`, desc: '', resourceIds: [read.id], scope: { dept: 'custom', deptIds: [] } } });
    expect(empty.status()).toBe(400);
    expect(await empty.json()).toMatchObject({ message: '自定义数据范围至少选择一个部门' });

    const ghost = await admin.post('/api/roles', { headers, data: { name: `e2e-scope-ghost-${stamp}`, desc: '', resourceIds: [read.id], scope: { dept: 'custom', deptIds: ['missing'] } } });
    expect(ghost.status()).toBe(400);
    expect(await ghost.json()).toMatchObject({ message: '部门不存在：missing' });

    const twice = await admin.post('/api/roles', { headers, data: { name: `e2e-scope-twice-${stamp}`, desc: '', resourceIds: [read.id], scope: { dept: 'custom', deptIds: [root.id, root.id] } } });
    expect(twice.status()).toBe(400);

    const role = await createRole(admin, headers, { name: `e2e-scope-${stamp}`, desc: '', resourceIds: [read.id], scope: { dept: 'custom', deptIds: [root.id] } });
    expect((await (await admin.get(`/api/roles/${role.id}`)).json()).data).toMatchObject({ scope: { dept: 'custom', deptIds: [root.id] } });

    const below = await admin.put(`/api/roles/${role.id}`, { headers, data: { desc: '', resourceIds: [read.id], scope: { dept: 'dept_and_below' } } });
    expect((await below.json()).data).toMatchObject({ scope: { dept: 'dept_and_below' } });
    const cleared = await admin.put(`/api/roles/${role.id}`, { headers, data: { desc: '', resourceIds: [read.id], scope: null } });
    expect((await cleared.json()).data).toMatchObject({ scope: null });

    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/department/${root.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });

  test('the console shows the conditions of a role and explains a refused permission', async ({ playwright, page }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const read = await resourceWith(admin, 'mall_read');
    const root = (await (await admin.post('/api/department', { headers, data: { name: `e2e-ui-abac-${stamp}` } })).json()).data as { id: string };
    const roleName = `e2e-ui-abac-${stamp}`;
    const role = await createRole(admin, headers, {
      name: roleName,
      desc: '',
      resourceIds: [read.id],
      conditions: NEVER,
      scope: { dept: 'custom', deptIds: [root.id] },
      rules: [{ resourceKey: 'mall_read', conditions: { ip: { deny: ['127.0.0.1'] } }, scope: { dept: 'self' } }]
    });
    const username = `e2e-ui-abac-${stamp}`;
    const created = await createUser(admin, headers, username, [role.id]);

    await page.goto(`${e2eEnv.webBasePath}/sys/roles`);
    const row = page.getByRole('row').filter({ hasText: roleName });
    await expect(row.getByText('自定义部门（1 个）')).toBeVisible();
    await expect(row.getByText(`访问时段 ${neverLabel()} 00:00-00:01`)).toBeVisible();
    await row.getByRole('button', { name: '编辑' }).click();
    const dialog = page.getByRole('dialog', { name: '编辑角色' });
    await expect(dialog.getByText('自定义部门', { exact: true })).toBeVisible();
    const windowRow = dialog.locator('.time-window');
    await expect(windowRow).toHaveCount(1);
    await expect(windowRow).toContainText('00:00');
    await expect(windowRow).toContainText('00:01');
    await expect(dialog.getByRole('button', { name: '保存' })).toBeInViewport();
    await expect(windowRow.locator('.el-checkbox.is-checked')).toHaveText([neverLabel()]);
    const rules = dialog.getByRole('table').filter({ hasText: 'mall_read' });
    await expect(rules).toContainText('商城管理-查询');
    await expect(rules).toContainText('访问时段 继承角色；来源网络 禁止 127.0.0.1');
    await expect(rules).toContainText('仅本人数据');
    await dialog.getByRole('button', { name: '取消' }).click();

    await page.goto(`${e2eEnv.webBasePath}/sys/authz-explain`);
    await page.locator('.el-form-item').filter({ hasText: '账号' }).locator('.el-select').click();
    await page.getByRole('option', { name: new RegExp(username) }).click();
    await page.locator('.el-form-item').filter({ hasText: '权限' }).locator('.el-select').click();
    await page.getByRole('option', { name: /商城管理-查询（mall_read）/ }).click();
    await page.getByRole('button', { name: '诊断' }).click();

    await expect(page.getByText('当前拒绝')).toBeVisible();
    await expect(page.getByText(/没有任何角色的条件得到满足/)).toBeVisible();
    const explained = page.getByRole('row').filter({ hasText: roleName });
    await expect(explained.getByText('拦下')).toBeVisible();
    await expect(explained.getByText(new RegExp(`仅允许 ${neverLabel()} 00:00-00:01`))).toBeVisible();
    await expect(explained.getByText(/在禁止的网段内/)).toBeVisible();
    await expect(explained.getByText('仅本人数据', { exact: true })).toBeVisible();

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/department/${root.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });
});
