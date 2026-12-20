import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const DAY = 'Str0ng!pass8';

type ResourceRow = { id: string; key: string };
type RouteEntry = { method: string; path: string; dataScoped: boolean };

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

const usersOf = async (context: APIRequestContext, headers: Record<string, string>) =>
  ((await (await context.get('/api/users', { headers })).json()).data as { id: string; username: string }[]) ?? [];

const names = (users: { username: string }[], prefix: string) => users.map(user => user.username).filter(name => name.startsWith(prefix)).sort();

test.use({ storageState: authStateFile });

test.describe('@smoke', () => {
  test('the data range of a role decides which accounts and records its holders see and touch', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    const stamp = Date.now();
    const prefix = `e2e-ds-${stamp}-`;

    const inventory = (await (await admin.get('/api/authz/routes')).json()).data.list as RouteEntry[];
    const scoped = (method: string, path: string) => inventory.find(entry => entry.method === method && entry.path === path)!.dataScoped;
    for (const [method, path] of [
      ['GET', '/api/users'],
      ['GET', '/api/users/page'],
      ['GET', '/api/users/:id'],
      ['PUT', '/api/users/:id'],
      ['DELETE', '/api/users/:id'],
      ['PUT', '/api/users/:id/password'],
      ['GET', '/api/mall/order/page'],
      ['GET', '/api/bi/data/meta'],
      ['GET', '/api/bi/data/meta/page/all'],
      ['PUT', '/api/bi/data/meta/:id'],
      ['DELETE', '/api/bi/data/meta/:id']
    ]) {
      expect(scoped(method, path), `${method} ${path}`).toBe(true);
    }
    for (const [method, path] of [['GET', '/api/roles'], ['GET', '/api/mall/shop'], ['GET', '/api/bi/view/meta']]) {
      expect(scoped(method, path), `${method} ${path}`).toBe(false);
    }

    const department = async (data: Record<string, unknown>) => ((await (await admin.post('/api/department', { headers, data })).json()).data) as { id: string };
    const root = await department({ name: `${prefix}总公司` });
    const research = await department({ name: `${prefix}研发中心`, parentId: root.id });
    const platform = await department({ name: `${prefix}平台组`, parentId: research.id });
    const sales = await department({ name: `${prefix}销售部`, parentId: root.id });

    const keys = ['users_read', 'users_update', 'users_delete', 'bi_read', 'bi_write', 'bi_delete'];
    const resources: string[] = [];
    for (const key of keys) {
      resources.push((await resourceWith(admin, key)).id);
    }
    const role = async (suffix: string, scope: Record<string, unknown>, resourceIds: string[] = resources) =>
      ((await (await admin.post('/api/roles', { headers, data: { name: `${prefix}${suffix}`, desc: '', resourceIds, scope } })).json()).data) as { id: string };
    const selfRole = await role('self', { dept: 'self' });
    const deptRole = await role('dept', { dept: 'dept' });
    const belowRole = await role('below', { dept: 'dept_and_below' });
    const customRole = await role('custom', { dept: 'custom', deptIds: [sales.id] });
    const authorRole = await role('author', { dept: 'all' }, [(await resourceWith(admin, 'bi_write')).id]);

    const staff = async (suffix: string, deptId: string, roleIds: string[]) => {
      const username = `${prefix}${suffix}`;
      expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: suffix, roleIds, deptId, mustChangePassword: false } })).status()).toBe(201);
      return { id: (await usersOf(admin, headers)).find(user => user.username === username)!.id, username, headers: await bearerOf(username, DAY) };
    };
    const inPlatform = await staff('平台', platform.id, [authorRole.id]);
    const inResearch = await staff('研发', research.id, [authorRole.id]);
    const inSales = await staff('销售', sales.id, [authorRole.id]);
    const selfAdmin = await staff('self', platform.id, [selfRole.id]);
    const deptAdmin = await staff('dept', research.id, [deptRole.id]);
    const belowAdmin = await staff('below', research.id, [belowRole.id]);
    const customAdmin = await staff('custom', platform.id, [customRole.id]);

    expect(names(await usersOf(admin, headers), prefix)).toEqual(
      [selfAdmin, deptAdmin, belowAdmin, customAdmin, inPlatform, inResearch, inSales].map(user => user.username.slice(prefix.length)).sort().map(name => prefix + name)
    );
    expect(names(await usersOf(admin, selfAdmin.headers), prefix)).toEqual([selfAdmin.username]);
    expect(names(await usersOf(admin, deptAdmin.headers), prefix)).toEqual([belowAdmin.username, deptAdmin.username, inResearch.username].sort());
    expect(names(await usersOf(admin, belowAdmin.headers), prefix)).toEqual(
      [belowAdmin.username, customAdmin.username, deptAdmin.username, inPlatform.username, inResearch.username, selfAdmin.username].sort()
    );
    expect(names(await usersOf(admin, customAdmin.headers), prefix)).toEqual([customAdmin.username, inSales.username].sort());
    expect((await usersOf(admin, selfAdmin.headers)).some(user => user.username === e2eEnv.adminUsername)).toBe(false);

    const paged = (await (await admin.get('/api/users/page?pageNo=1&pageSize=50', { headers: selfAdmin.headers })).json()).data as {
      list: { username: string }[];
      count: number;
    };
    expect(names(paged.list, prefix)).toEqual([selfAdmin.username]);
    expect(paged.count).toBe(1);

    type Response = { status(): number; json(): Promise<unknown> };
    const attempts: [string, Promise<Response>][] = [
      ['read', admin.get(`/api/users/${inSales.id}`, { headers: deptAdmin.headers })],
      ['update', admin.put(`/api/users/${inSales.id}`, { headers: deptAdmin.headers, data: { roleIds: [], username: inSales.username, nickName: '改' } })],
      ['reset', admin.put(`/api/users/${inSales.id}/password`, { headers: deptAdmin.headers, data: { password: DAY } })],
      ['delete', admin.delete(`/api/users/${inSales.id}`, { headers: deptAdmin.headers })]
    ];
    for (const [label, pending] of attempts) {
      const response = await pending;
      expect(response.status(), label).toBe(403);
      expect(await response.json(), label).toMatchObject({ code: 11024, message: '目标不在你的数据范围内' });
    }
    expect((await usersOf(admin, headers)).some(user => user.id === inSales.id)).toBe(true);

    const inside = await admin.put(`/api/users/${inResearch.id}`, { headers: deptAdmin.headers, data: { roleIds: [authorRole.id], username: inResearch.username, nickName: '本部门可改' } });
    expect(inside.status()).toBe(200);

    const meta = async (creator: { headers: Record<string, string> }, suffix: string) => {
      const response = await admin.post('/api/bi/data/meta', { headers: creator.headers, data: { name: `${prefix}${suffix}`, desc: '' } });
      expect(response.status(), await response.text()).toBe(201);
      return { id: ((await response.json()).data.identifiers[0] as { id: string }).id };
    };
    const byPlatform = await meta(inPlatform, '平台的数据');
    const byResearch = await meta(inResearch, '研发的数据');
    const bySales = await meta(inSales, '销售的数据');
    const metaNames = async (headers: Record<string, string>) =>
      (((await (await admin.get('/api/bi/data/meta', { headers })).json()).data as { name: string }[]).map(item => item.name).filter(name => name.startsWith(prefix))).sort();
    expect(await metaNames(headers)).toHaveLength(3);
    expect(await metaNames(deptAdmin.headers)).toEqual([`${prefix}研发的数据`]);
    expect(await metaNames(belowAdmin.headers)).toEqual([`${prefix}平台的数据`, `${prefix}研发的数据`]);
    expect(await metaNames(customAdmin.headers)).toEqual([`${prefix}销售的数据`]);

    const foreign = await admin.get(`/api/bi/data/meta/${byPlatform.id}`, { headers: deptAdmin.headers });
    expect(foreign.status()).toBe(403);
    expect(await foreign.json()).toMatchObject({ code: 11024 });
    expect((await admin.put(`/api/bi/data/meta/${byPlatform.id}`, { headers: deptAdmin.headers, data: { name: '越权', desc: '' } })).status()).toBe(403);
    expect((await admin.delete(`/api/bi/data/meta/${byPlatform.id}`, { headers: deptAdmin.headers })).status()).toBe(403);
    expect(await metaNames(headers)).toHaveLength(3);

    const own = await admin.get(`/api/bi/data/meta/${byResearch.id}`, { headers: deptAdmin.headers });
    expect(own.status()).toBe(200);
    expect((await admin.delete(`/api/bi/data/meta/${byResearch.id}`, { headers: deptAdmin.headers })).status()).toBe(200);

    expect((await admin.put(`/api/roles/${deptRole.id}`, { headers, data: { desc: '', resourceIds: resources, scope: { dept: 'dept_and_below' } } })).status()).toBe(200);
    expect(names(await usersOf(admin, deptAdmin.headers), prefix)).toEqual(
      [belowAdmin.username, customAdmin.username, deptAdmin.username, inPlatform.username, inResearch.username, selfAdmin.username].sort()
    );

    for (const id of [byPlatform.id, bySales.id]) {
      expect((await admin.delete(`/api/bi/data/meta/${id}`, { headers })).status()).toBe(200);
    }
    for (const user of [selfAdmin, deptAdmin, belowAdmin, customAdmin, inPlatform, inResearch, inSales]) {
      expect((await admin.delete(`/api/users/${user.id}`, { headers })).status()).toBe(200);
    }
    for (const id of [selfRole.id, deptRole.id, belowRole.id, customRole.id, authorRole.id]) {
      expect((await admin.delete(`/api/roles/${id}`, { headers })).status()).toBe(200);
    }
    for (const id of [platform.id, sales.id, research.id, root.id]) {
      expect((await admin.delete(`/api/department/${id}`, { headers })).status()).toBe(200);
    }
    await admin.dispose();
  });
});
