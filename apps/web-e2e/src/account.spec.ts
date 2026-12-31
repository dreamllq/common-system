import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const STRONG = 'Str0ng!pass9';
const RESET = 'An0ther!pass7';
const FINAL = 'Th!rd9pass';

type DepartmentNode = {
  id: string;
  name: string;
  sort: number;
  areaCode: string | null;
  isActive: boolean;
  memberCount: number;
  parent: { id: string } | null;
  children: DepartmentNode[];
};
type UserRow = { id: string; username: string; kind: string; deptId: string | null; dept: { id: string; name: string } | null; mustChangePassword: boolean };
type ResourceRow = { id: string; key: string };

const newContext = () => request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });

const login = async (username: string, password: string) => {
  const anonymous = await newContext();
  const response = await anonymous.post('/api/auth/login', { data: { username, password } });
  const status = response.status();
  const body = (await response.json()) as { data?: { access_token?: string } };
  await anonymous.dispose();
  return { status, token: body.data?.access_token };
};

const bearerOf = async (username: string, password: string) => {
  const { status, token } = await login(username, password);
  expect(status).toBe(201);
  return { Authorization: `Bearer ${token as string}` };
};

const adminHeaders = async (admin: APIRequestContext) => ({
  'x-csrf-token': (await admin.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value ?? ''
});

const usersOf = async (admin: APIRequestContext) => (await (await admin.get('/api/users')).json()).data as UserRow[];
const findUser = async (admin: APIRequestContext, username: string) => (await usersOf(admin)).find(user => user.username === username)!;
const treeOf = async (admin: APIRequestContext) => (await (await admin.get('/api/department/tree')).json()).data as DepartmentNode[];
const resourceWith = async (admin: APIRequestContext, key: string) =>
  ((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(resource => resource.key === key)!;

const createRoleWith = async (admin: APIRequestContext, headers: Record<string, string>, name: string, key: string) =>
  ((await (await admin.post('/api/roles', { headers, data: { name, desc: key, resourceIds: [(await resourceWith(admin, key)).id] } })).json()).data) as { id: string };

const createDepartment = async (admin: APIRequestContext, headers: Record<string, string>, data: Record<string, unknown>) => {
  const response = await admin.post('/api/department', { headers, data });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).data as DepartmentNode;
};

const names = (nodes: DepartmentNode[]) => nodes.map(node => node.name);

test.use({ storageState: authStateFile });

test.describe('@smoke', () => {
  test('departments form a tree that refuses dangling names, cycles and members', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const root = await createDepartment(admin, headers, { name: `总部-${stamp}`, areaCode: '310000' });
    const research = await createDepartment(admin, headers, { name: `研发中心-${stamp}`, parentId: root.id, sort: 2 });
    const east = await createDepartment(admin, headers, { name: `华东区-${stamp}`, parentId: root.id, sort: 1, areaCode: '310000' });
    const platform = await createDepartment(admin, headers, { name: `平台组-${stamp}`, parentId: research.id });
    expect(root).toMatchObject({ parent: null, sort: 0, isActive: true, areaCode: '310000' });

    const tree = (await treeOf(admin)).find(node => node.id === root.id)!;
    expect(tree).toMatchObject({ parent: null, memberCount: 0 });
    expect(names(tree.children)).toEqual([`华东区-${stamp}`, `研发中心-${stamp}`]);
    expect(tree.children[0]).toMatchObject({ id: east.id, areaCode: '310000', parent: { id: root.id } });
    expect(names(tree.children[1].children)).toEqual([`平台组-${stamp}`]);

    const duplicate = await admin.post('/api/department', { headers, data: { name: `平台组-${stamp}`, parentId: research.id } });
    expect(duplicate.status()).toBe(400);
    expect(await duplicate.json()).toMatchObject({ message: '同一上级下已存在同名部门' });

    const renamed = `平台工程组-${stamp}`;
    const moved = await admin.put(`/api/department/${platform.id}`, { headers, data: { name: renamed, parentId: root.id, sort: 3 } });
    expect(moved.status()).toBe(200);
    expect(await moved.json()).toMatchObject({ data: { name: renamed, parent: { id: root.id } } });
    expect(names((await treeOf(admin)).find(node => node.id === root.id)!.children)).toEqual([`华东区-${stamp}`, `研发中心-${stamp}`, renamed]);

    const cycle = await admin.put(`/api/department/${root.id}`, { headers, data: { parentId: research.id } });
    expect(cycle.status()).toBe(400);
    expect(await cycle.json()).toMatchObject({ message: '不能把部门移动到它自己的下级部门下面' });
    const self = await admin.put(`/api/department/${root.id}`, { headers, data: { parentId: root.id } });
    expect(self.status()).toBe(400);

    const username = `e2e-staff-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: STRONG, nickName: 'staff', roleIds: [], deptId: research.id, mustChangePassword: false } })).status()).toBe(201);
    const researchNode = (node: DepartmentNode): DepartmentNode[] => [node, ...node.children.flatMap(researchNode)];
    const counted = researchNode((await treeOf(admin)).find(node => node.id === root.id)!).find(node => node.id === research.id)!;
    expect(counted.memberCount).toBe(1);
    expect(await findUser(admin, username)).toMatchObject({ kind: 'staff', deptId: research.id, mustChangePassword: false, dept: { id: research.id, name: `研发中心-${stamp}` } });

    const staff = await newContext();
    const bearer = await bearerOf(username, STRONG);
    const profile = (await (await staff.get('/api/session/user', { headers: bearer })).json()).data as UserRow;
    expect(profile).toMatchObject({ kind: 'staff', dept: { name: `研发中心-${stamp}` }, mustChangePassword: false });
    expect((await staff.get('/api/department/tree', { headers: bearer })).status()).toBe(403);
    expect((await (await newContext()).get('/api/department/tree')).status()).toBe(401);

    expect((await admin.put(`/api/department/${east.id}`, { headers, data: { isActive: false } })).status()).toBe(200);
    const staffRow = await findUser(admin, username);
    const intoDisabled = await admin.put(`/api/users/${staffRow.id}`, { headers, data: { roleIds: [], username, nickName: 'staff', deptId: east.id } });
    expect(intoDisabled.status()).toBe(400);
    expect(await intoDisabled.json()).toMatchObject({ message: '部门已停用，不能再归入成员或下级部门' });

    const withChildren = await admin.delete(`/api/department/${root.id}`, { headers });
    expect(withChildren.status()).toBe(400);
    expect(await withChildren.json()).toMatchObject({ message: '请先删除或移走该部门的下级部门' });
    const withMembers = await admin.delete(`/api/department/${research.id}`, { headers });
    expect(withMembers.status()).toBe(400);
    expect(await withMembers.json()).toMatchObject({ message: '请先把该部门的成员移到其他部门' });

    const movedOut = await admin.put(`/api/users/${staffRow.id}`, { headers, data: { roleIds: [], username, nickName: 'staff', deptId: null } });
    expect(movedOut.status()).toBe(200);
    expect(await findUser(admin, username)).toMatchObject({ deptId: null, dept: null });

    expect((await admin.delete(`/api/department/${platform.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/users/${staffRow.id}`, { headers })).status()).toBe(200);
    for (const id of [east.id, research.id, root.id]) {
      expect((await admin.delete(`/api/department/${id}`, { headers })).status()).toBe(200);
    }
    expect((await treeOf(admin)).some(node => node.id === root.id)).toBe(false);

    await Promise.all([admin.dispose(), staff.dispose()]);
  });

  test('an account created by an administrator is staff and a customer never carries roles', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const role = await createRoleWith(admin, headers, `e2e-kind-${stamp}`, 'users_read');
    const staffName = `e2e-default-${stamp}`;
    const customerName = `e2e-customer-${stamp}`;

    expect((await admin.post('/api/users', { headers, data: { username: staffName, password: STRONG, nickName: 'default', roleIds: [] } })).status()).toBe(201);
    expect(await findUser(admin, staffName)).toMatchObject({ kind: 'staff', mustChangePassword: true });

    const refused = await admin.post('/api/users', { headers, data: { username: customerName, password: STRONG, nickName: 'customer', roleIds: [role.id], kind: 'customer' } });
    expect(refused.status()).toBe(400);
    expect(await refused.json()).toMatchObject({ message: '客户账号不能分配角色' });

    expect((await admin.post('/api/users', { headers, data: { username: customerName, password: STRONG, nickName: 'customer', roleIds: [], kind: 'customer' } })).status()).toBe(201);
    const customer = await findUser(admin, customerName);
    expect(customer).toMatchObject({ kind: 'customer', mustChangePassword: true });

    const backToStaff = await admin.put(`/api/users/${customer.id}`, { headers, data: { roleIds: [role.id], username: customerName, nickName: 'customer', kind: 'customer' } });
    expect(backToStaff.status()).toBe(400);
    expect(await backToStaff.json()).toMatchObject({ message: '客户账号不能分配角色' });

    const promoted = await admin.put(`/api/users/${customer.id}`, { headers, data: { roleIds: [role.id], username: customerName, nickName: 'customer', kind: 'staff' } });
    expect(promoted.status()).toBe(200);
    expect(await findUser(admin, customerName)).toMatchObject({ kind: 'staff' });

    for (const name of [staffName, customerName]) {
      expect((await admin.delete(`/api/users/${(await findUser(admin, name)).id}`, { headers })).status()).toBe(200);
    }
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });

  test('a reset password logs every session out and holds the account back until the password is changed', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const role = await createRoleWith(admin, headers, `e2e-reset-${stamp}`, 'users_read');
    const username = `e2e-reset-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: STRONG, nickName: 'reset', roleIds: [role.id], mustChangePassword: false } })).status()).toBe(201);
    const created = await findUser(admin, username);
    const operator = (await findUser(admin, e2eEnv.adminUsername)).id;

    const reader = await newContext();
    const before = await bearerOf(username, STRONG);
    expect((await reader.get('/api/users', { headers: before })).status()).toBe(200);

    const superAdmin = await findUser(admin, e2eEnv.adminUsername);
    const refusedSuper = await admin.put(`/api/users/${superAdmin.id}/password`, { headers, data: { password: RESET } });
    expect(refusedSuper.status()).toBe(403);
    expect(await refusedSuper.json()).toMatchObject({ message: '不能重置超级管理员的密码' });

    const weak = await admin.put(`/api/users/${created.id}/password`, { headers, data: { password: 'weak' } });
    expect(weak.status()).toBe(400);
    expect((await weak.json()).code).toBe(11020);

    const reset = await admin.put(`/api/users/${created.id}/password`, { headers, data: { password: RESET } });
    expect(reset.status()).toBe(200);
    expect((await reader.get('/api/users', { headers: before })).status()).toBe(401);
    expect((await login(username, STRONG)).status).toBe(401);

    const held = await bearerOf(username, RESET);
    const second = await bearerOf(username, RESET);
    const heldBack = await reader.get('/api/users', { headers: held });
    expect(heldBack.status()).toBe(403);
    expect(await heldBack.json()).toMatchObject({ code: 11019, message: '请先修改密码后再继续操作' });
    expect((await reader.delete(`/api/users/${created.id}`, { headers: held })).status()).toBe(403);
    const profile = (await (await reader.get('/api/session/user', { headers: held })).json()).data as UserRow;
    expect(profile.mustChangePassword).toBe(true);

    const wrong = await reader.post('/api/auth/password', { headers: held, data: { oldPassword: 'wrong-password', newPassword: FINAL } });
    expect(wrong.status()).toBe(400);
    expect(await wrong.json()).toMatchObject({ code: 11022, message: '原密码错误' });
    const reused = await reader.post('/api/auth/password', { headers: held, data: { oldPassword: RESET, newPassword: RESET } });
    expect(reused.status()).toBe(400);
    expect((await reused.json()).code).toBe(11021);
    expect((await reader.get('/api/session/user', { headers: held })).status()).toBe(200);

    const changed = await reader.post('/api/auth/password', { headers: held, data: { oldPassword: RESET, newPassword: FINAL } });
    expect(changed.status()).toBe(200);
    expect((await reader.get('/api/users', { headers: held })).status()).toBe(200);
    expect(((await (await reader.get('/api/session/user', { headers: held })).json()).data as UserRow).mustChangePassword).toBe(false);
    expect((await reader.get('/api/users', { headers: second })).status()).toBe(401);

    const events = (await (await admin.get(`/api/audit/security?userId=${created.id}&pageSize=200`)).json()).data.list as {
      action: string;
      result: string;
      reason?: string | null;
      details: { forced?: boolean; operator?: string } | null;
    }[];
    expect(events).toContainEqual(expect.objectContaining({ action: 'password.reset', result: 'success', details: { operator } }));
    expect(events).toContainEqual(expect.objectContaining({ action: 'password.changed', result: 'success', details: { forced: true } }));
    expect(events).toContainEqual(expect.objectContaining({ action: 'password.changed', result: 'failure', reason: 'wrong password' }));
    expect(events).toContainEqual(expect.objectContaining({ action: 'access.denied', result: 'denied', reason: 'password change pending' }));
    const catalog = (await (await admin.get('/api/audit/security/catalog')).json()).data as { action: string; label: string }[];
    expect(catalog).toContainEqual({ action: 'password.reset', label: '口令被重置' });

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    await Promise.all([admin.dispose(), reader.dispose()]);
  });

  test('the console shows departments and walks a held back account through the password change', async ({ playwright, browser, page }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const rootName = `界面总部-${stamp}`;
    const root = await createDepartment(admin, headers, { name: rootName });
    const role = await createRoleWith(admin, headers, `e2e-ui-reset-${stamp}`, 'users_read');
    const username = `e2e-ui-reset-${stamp}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: STRONG, nickName: '界面重置', roleIds: [role.id], deptId: root.id, mustChangePassword: false } })).status()).toBe(201);
    const created = await findUser(admin, username);

    await page.goto(`${e2eEnv.webBasePath}/sys/department`);
    const rootNode = page.locator('.el-tree-node__content').filter({ hasText: rootName });
    await rootNode.click();
    await expect(rootNode.getByText('1人')).toBeVisible();
    await expect(page.getByRole('button', { name: '创建下级部门' })).toBeEnabled();
    await expect(page.getByText('根部门', { exact: true })).toBeVisible();

    await page.goto(`${e2eEnv.webBasePath}/sys/users`);
    await expect(page.getByRole('columnheader', { name: '部门' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: '类型' })).toBeVisible();
    const row = page.getByRole('row').filter({ hasText: username });
    await expect(row.getByText('员工')).toBeVisible();
    await expect(row.getByText(rootName)).toBeVisible();
    await expect(row.getByRole('button', { name: '重置密码' })).toBeVisible();

    expect((await admin.put(`/api/users/${created.id}/password`, { headers, data: { password: RESET } })).status()).toBe(200);

    const own = await browser.newContext();
    const ownPage = await own.newPage();
    await ownPage.goto(`${e2eEnv.webBasePath}/login`);
    await ownPage.getByRole('textbox', { name: '用户名', exact: true }).fill(username);
    await ownPage.getByLabel('密码', { exact: true }).fill(RESET);
    await ownPage.getByRole('button', { name: '确认' }).click();

    const dialog = ownPage.getByRole('dialog', { name: '修改密码' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('首次登录或密码已被重置，请先修改密码后再继续操作')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '取消' })).toHaveCount(0);

    await dialog.getByLabel('当前密码').fill('wrong-password');
    await dialog.getByLabel('新密码', { exact: true }).fill(FINAL);
    await dialog.getByLabel('确认新密码').fill(FINAL);
    await dialog.getByRole('button', { name: '确认' }).click();
    await expect(ownPage.getByText('原密码错误')).toBeVisible();

    await dialog.getByLabel('当前密码').fill(RESET);
    await dialog.getByRole('button', { name: '确认' }).click();
    await expect(ownPage.getByText('登录用户：')).toBeVisible();
    await expect(dialog).toHaveCount(0);

    await ownPage.goto(`${e2eEnv.webBasePath}/sys/users`);
    await expect(ownPage.getByRole('columnheader', { name: '用户' })).toBeVisible();
    await expect(ownPage.getByRole('cell', { name: username }).first()).toBeVisible();
    await ownPage.getByRole('button', { name: '界面重置' }).click();
    await expect(ownPage.getByRole('menuitem', { name: '修改密码' })).toBeVisible();
    await own.close();

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/roles/${role.id}`, { headers })).status()).toBe(200);
    expect((await admin.delete(`/api/department/${root.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });
});
