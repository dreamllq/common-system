import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'node:http';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const DAY = 'Str0ng!pass8';

type ResourceRow = { id: string; key: string };
type UserRow = { id: string; username: string | null; nickName: string | null; kind: string };
type ProviderView = { provider: string; name: string; enabled: boolean; clientId: string; secretSet: boolean; autoRegister: boolean; redirectUri: string; endpoints: Record<string, string> | null; clientSecret?: string };

const newContext = () => request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });

const adminHeaders = async (admin: APIRequestContext) => ({
  'x-csrf-token': (await admin.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value ?? ''
});

const resourceWith = async (admin: APIRequestContext, key: string) =>
  ((await (await admin.get('/api/resources')).json()).data as ResourceRow[]).find(resource => resource.key === key)!;

const usersOf = async (admin: APIRequestContext) => (await (await admin.get('/api/users')).json()).data as UserRow[];

const json = (response: ServerResponse, status: number, body: unknown) => {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
};

const openIdOf = (code: string) => code.replace(/^c-/, '').replace(/-code$/, '');

/** The identifier a fake platform hands out comes from the code or, on later calls, from the access token. */
const keyOf = (url: URL) => {
  const code = url.searchParams.get('code');
  return code ? openIdOf(code) : String(url.searchParams.get('access_token') ?? '').replace(/^[a-z]+-at-/, '');
};

/** One server that answers like the four platforms, in each one's own dialect. */
const startFakeProviders = (): Promise<{ server: Server; baseUrl: string }> =>
  new Promise(resolve => {
    const server = createServer(async (request: IncomingMessage, response: ServerResponse) => {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const [, provider, step] = url.pathname.split('/');
      if (step === 'authorize') {
        const target = `${url.searchParams.get('redirect_uri')}?code=c-${provider}-${Date.now() % 100000}-code&state=${url.searchParams.get('state')}`;
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(`<!doctype html><title>Fake ${provider}</title><h1>Fake ${provider}</h1><a id="approve" href="${target}">同意授权</a>`);
        return;
      }
      const openId = keyOf(url);
      switch (`${provider}/${step}`) {
        case 'qq/token':
          response.writeHead(200, { 'content-type': 'text/plain' });
          response.end(`access_token=qq-at-${openId}&expires_in=7200&`);
          return;
        case 'qq/me':
          response.writeHead(200, { 'content-type': 'text/plain' });
          response.end(`callback( {"client_id":"qq-app","openid":"${openId}"} );`);
          return;
        case 'qq/user':
          json(response, 200, { ret: 0, msg: 'ok', nickname: `QQ用户 ${openId.slice(-5)}`, figureurl_qq_2: 'https://qq.example/avatar.png' });
          return;
        case 'feishu/token':
          json(response, 200, { code: 0, access_token: 'fs-at', expires_in: 7200, refresh_token: 'r' });
          return;
        case 'feishu/user':
          json(response, 200, { code: 0, data: { name: '飞书用户', avatar_url: 'https://fs.example/a.png', open_id: openId, union_id: `union-${openId}` } });
          return;
        case 'dingtalk/token':
          json(response, 200, { expireIn: 7200, accessToken: 'dt-at', refreshToken: 'r' });
          return;
        case 'dingtalk/user':
          if (request.headers['x-acs-dingtalk-access-token'] !== 'dt-at') {
            json(response, 401, { code: 'invalidAuthentication', message: 'token' });
            return;
          }
          json(response, 200, { nick: '钉钉用户', avatarUrl: 'https://dt.example/a.png', openId, unionId: `union-${openId}` });
          return;
        case 'wechat/token':
          json(response, 200, { access_token: 'wx-at', openid: openId, unionid: `union-${openId}` });
          return;
        case 'wechat/user':
          json(response, 200, { nickname: '微信用户', headimgurl: 'https://wx.example/a.png' });
          return;
        default:
          json(response, 404, { message: `no route for ${url.pathname}` });
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${address.port}` });
    });
  });

test.use({ storageState: authStateFile });

test.describe('@smoke', () => {
  let fake: { server: Server; baseUrl: string };

  test.beforeAll(async () => {
    fake = await startFakeProviders();
  });

  test.afterAll(async () => {
    await new Promise<void>(resolve => fake.server.close(() => resolve()));
  });

  /** Playwright starts a new worker after a failed test, so the fake server may live on another port now. */
  const pointProvidersAtFake = async (admin: APIRequestContext, headers: Record<string, string>) => {
    for (const provider of ['wechat', 'qq', 'dingtalk', 'feishu']) {
      await configure(admin, headers, provider, { endpoints: endpointsFor(provider) });
    }
  };

  const endpointsFor = (provider: string) => ({
    authorize: `${fake.baseUrl}/${provider}/authorize`,
    token: `${fake.baseUrl}/${provider}/token`,
    user: `${fake.baseUrl}/${provider}/user`,
    ...(provider === 'qq' ? { openid: `${fake.baseUrl}/qq/me` } : {})
  });

  const configure = async (admin: APIRequestContext, headers: Record<string, string>, provider: string, data: Record<string, unknown>) =>
    (await (await admin.put(`/api/authz/identity-providers/${provider}`, { headers, data })).json()).data as ProviderView;

  const authorize = async (provider: string, query = '', headers: Record<string, string> = {}) => {
    const anonymous = await newContext();
    const response = await anonymous.get(`/api/auth/identity/${provider}/authorize-url${query}`, { headers });
    const body = (await response.json()) as { data: { url: string; state: string }; code?: number; message?: string };
    await anonymous.dispose();
    return body;
  };

  const startBind = async (provider: string, bearer: Record<string, string>) => {
    const anonymous = await newContext();
    const response = await anonymous.get(`/api/auth/identity/${provider}/bind-url?returnTo=/web/account`, { headers: bearer });
    const body = (await response.json()) as { data: { url: string; state: string } };
    await anonymous.dispose();
    return body.data.state;
  };

  const loginAs = async (provider: string, code: string, query = '') => {
    const started = await authorize(provider, query);
    const anonymous = await newContext();
    const response = await anonymous.post('/api/auth/identity/login', { data: { provider, code, state: started.data.state } });
    const body = (await response.json()) as { data?: { access_token: string }; code?: number; message?: string };
    await anonymous.dispose();
    return { status: response.status(), token: body.data?.access_token, code: body.code, message: body.message };
  };

  const loginWith = (provider: string, query = '') => loginAs(provider, `c-${provider}-${Math.floor(Math.random() * 1e6)}-code`, query);

  const createStaff = async (admin: APIRequestContext, headers: Record<string, string>, suffix: string) => {
    const username = `e2e-identity-${suffix}-${Date.now()}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: suffix, roleIds: [], mustChangePassword: false } })).status()).toBe(201);
    const user = (await usersOf(admin)).find(item => item.username === username)!;
    const anonymous = await newContext();
    const token = (await (await anonymous.post('/api/auth/login', { data: { username, password: DAY } })).json()).data.access_token as string;
    await anonymous.dispose();
    return { id: user.id, bearer: { Authorization: `Bearer ${token}` } };
  };

  const mine = async (admin: APIRequestContext, headers: Record<string, string>) =>
    ((await (await admin.get('/api/auth/identity/mine', { headers })).json()).data ?? []) as { id: string; provider: string; account: string }[];

  test('providers are configured under their own permission and only enabled ones are offered', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);

    const listResponse = await admin.get('/api/authz/identity-providers');
    expect(listResponse.status(), await listResponse.text()).toBe(200);
    const listed = (await listResponse.json()).data as ProviderView[];
    expect(listed.map(view => view.provider)).toEqual(['wechat', 'qq', 'dingtalk', 'feishu']);
    expect(listed.every(view => view.enabled === false && view.secretSet === false)).toBe(true);
    expect(listed[0]).not.toHaveProperty('clientSecret');
    expect(listed[0].redirectUri).toBe('http://127.0.0.1:3100/api/auth/identity/wechat/callback');
    expect((await (await newContext()).get('/api/authz/identity-providers')).status()).toBe(401);

    const refused = await admin.put('/api/authz/identity-providers/feishu', { headers, data: { enabled: true } });
    expect(refused.status()).toBe(400);
    expect(await refused.json()).toMatchObject({ message: '启用前请先填写 AppID 与 AppSecret' });
    expect((await admin.put('/api/authz/identity-providers/github', { headers, data: { enabled: true } })).status()).toBe(400);

    for (const provider of ['qq', 'feishu', 'dingtalk', 'wechat']) {
      const view = await configure(admin, headers, provider, {
        clientId: `${provider}-app`,
        clientSecret: `${provider}-secret`,
        enabled: true,
        autoRegister: provider !== 'qq',
        endpoints: endpointsFor(provider)
      });
      expect(view, provider).toMatchObject({ enabled: true, secretSet: true, clientId: `${provider}-app`, autoRegister: provider !== 'qq' });
      expect(view, provider).not.toHaveProperty('clientSecret');
    }
    expect(await configure(admin, headers, 'qq', { clientSecret: '' })).toMatchObject({ secretSet: true });

    const anonymous = await newContext();
    const offeredResponse = await anonymous.get('/api/auth/identity/providers');
    expect(offeredResponse.status(), await offeredResponse.text()).toBe(200);
    const offered = (await offeredResponse.json()).data as { provider: string; name: string }[];
    expect(offered.map(item => item.provider)).toEqual(['wechat', 'qq', 'dingtalk', 'feishu']);
    await anonymous.dispose();

    const read = await resourceWith(admin, 'users_read');
    const role = ((await (await admin.post('/api/roles', { headers, data: { name: `e2e-identity-limited-${Date.now()}`, desc: '', resourceIds: [read.id] } })).json()).data) as { id: string };
    const username = `e2e-identity-limited-${Date.now()}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: 'limited', roleIds: [role.id], mustChangePassword: false } })).status()).toBe(201);
    const limited = await newContext();
    const login = await limited.post('/api/auth/login', { data: { username, password: DAY } });
    const limitedHeaders = { Authorization: `Bearer ${(await login.json()).data.access_token}` };
    expect((await admin.get('/api/authz/identity-providers', { headers: limitedHeaders })).status()).toBe(403);
    expect((await admin.put('/api/authz/identity-providers/qq', { headers: { ...limitedHeaders, 'x-csrf-token': '' }, data: { name: 'x' } })).status()).toBe(403);
    await limited.dispose();
    await admin.dispose();
  });

  test('a third-party account logs in, registers once and lands in the client system', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    await pointProvidersAtFake(admin, headers);

    await configure(admin, headers, 'qq', { autoRegister: false });
    const unknown = await loginWith('qq');
    expect(unknown.status).toBe(403);
    expect(unknown).toMatchObject({ code: 11031, message: '这个第三方账号还没有绑定本系统账号，请先用其它方式登录后绑定' });

    await configure(admin, headers, 'qq', { autoRegister: true });
    const first = await loginWith('qq');
    expect(first.status).toBe(201);
    expect(first.token).toBeTruthy();

    const disabled = await configure(admin, headers, 'feishu', { enabled: false });
    expect(disabled.enabled).toBe(false);
    const off = await authorize('feishu');
    expect(off.code).toBe(11030);
    expect(off.message).toBe('飞书登录没有启用');
    await configure(admin, headers, 'feishu', { enabled: true });

    const evil = await authorize('dingtalk', '?returnTo=https://evil.example/web');
    const evilRedirect = await (await newContext()).get(`/api/auth/identity/dingtalk/callback?code=c-dingtalk-1-code&state=${(evil as { data: { state: string } }).data.state}`, { maxRedirects: 0 });
    expect(evilRedirect.status()).toBe(302);
    expect(evilRedirect.headers().location).toMatch(/^http:\/\/127\.0\.0\.1:4173\/(\?|$)/);
    await admin.dispose();
  });

  test('the four platforms each log an account in through their own dialect', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });

    for (const provider of ['qq', 'feishu', 'dingtalk', 'wechat']) {
      const login = await loginWith(provider);
      expect(login.status, provider).toBe(201);
      const me = (await (await admin.get('/api/session/user', { headers: { Authorization: `Bearer ${login.token}` } })).json()).data as UserRow;
      expect(me.kind, provider).toBe('customer');
      expect(me.nickName, provider).toContain(provider === 'qq' ? 'QQ用户' : provider === 'feishu' ? '飞书用户' : provider === 'dingtalk' ? '钉钉用户' : '微信用户');

      const consoleRoute = await admin.get('/api/users', { headers: { Authorization: `Bearer ${login.token}` } });
      expect(consoleRoute.status(), provider).toBe(403);
      expect(await consoleRoute.json(), provider).toMatchObject({ code: 11028 });

      const explicit = await loginWith(provider, '?system=console');
      expect(explicit.status, provider).toBe(403);
      expect(explicit.code, provider).toBe(11027);
    }
    await admin.dispose();
  });

  test('a state is used once, a third-party account belongs to one account and the last way to log in stays', async ({ playwright }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    await pointProvidersAtFake(admin, headers);
    const callback = (state: string) => `/api/auth/identity/wechat/callback?code=c-wechat-to-bind-code&state=${state}`;

    const started = await authorize('wechat');
    const anonymous = await newContext();
    const first = await anonymous.post('/api/auth/identity/login', { data: { provider: 'wechat', code: 'c-wechat-shared-code', state: started.data.state } });
    expect(first.status()).toBe(201);
    const again = await anonymous.post('/api/auth/identity/login', { data: { provider: 'wechat', code: 'c-wechat-shared-code', state: started.data.state } });
    expect(again.status()).toBe(403);
    expect(await again.json()).toMatchObject({ code: 11034 });
    const wrongProvider = await anonymous.post('/api/auth/identity/login', { data: { provider: 'feishu', code: 'c-x', state: (await authorize('wechat')).data.state } });
    expect(await wrongProvider.json()).toMatchObject({ code: 11034 });
    const firstToken = (await first.json()).data.access_token as string;
    await anonymous.dispose();

    const owner = (await (await admin.get('/api/session/user', { headers: { Authorization: `Bearer ${firstToken}` } })).json()).data as UserRow;
    const repeated = await loginAs('wechat', 'c-wechat-shared-code');
    expect(repeated.status).toBe(201);
    const sameAccount = (await (await admin.get('/api/session/user', { headers: { Authorization: `Bearer ${repeated.token}` } })).json()).data as UserRow;
    expect(sameAccount.id).toBe(owner.id);
    expect((await mine(admin, { Authorization: `Bearer ${repeated.token}` }))[0]).toMatchObject({ provider: 'wechat' });
    expect((await mine(admin, { Authorization: `Bearer ${repeated.token}` }))[0].account).toContain('…');

    const alice = await createStaff(admin, headers, '甲');
    const bob = await createStaff(admin, headers, '乙');

    const aliceState = await startBind('wechat', alice.bearer);
    const bound = await admin.get(callback(aliceState), { maxRedirects: 0 });
    expect(bound.status()).toBe(302);
    expect(bound.headers().location).toBe('http://127.0.0.1:4173/web/account?bound=wechat');
    const aliceIdentities = await mine(admin, alice.bearer);
    expect(aliceIdentities).toHaveLength(1);

    const replayed = await admin.get(callback(aliceState), { maxRedirects: 0 });
    expect(replayed.headers().location).toContain('error=11034');

    const bobState = await startBind('wechat', bob.bearer);
    const taken = await admin.get(callback(bobState), { maxRedirects: 0 });
    expect(taken.headers().location).toContain('error=11032');

    const viaThirdParty = await loginAs('wechat', 'c-wechat-to-bind-code');
    const landed = (await (await admin.get('/api/session/user', { headers: { Authorization: `Bearer ${viaThirdParty.token}` } })).json()).data as UserRow;
    expect(landed.id).toBe(alice.id);

    expect((await admin.delete(`/api/auth/identity/mine/${aliceIdentities[0].id}`, { headers: bob.bearer })).status()).toBe(400);
    expect((await admin.delete(`/api/auth/identity/mine/${aliceIdentities[0].id}`, { headers: alice.bearer })).status()).toBe(200);
    expect(await mine(admin, alice.bearer)).toHaveLength(0);
    expect((await admin.delete('/api/auth/identity/mine/missing', { headers: alice.bearer })).status()).toBe(400);

    const customer = await loginWith('feishu');
    const only = await mine(admin, { Authorization: `Bearer ${customer.token}` });
    const lastMethod = await admin.delete(`/api/auth/identity/mine/${only[0].id}`, { headers: { Authorization: `Bearer ${customer.token}` } });
    expect(lastMethod.status()).toBe(400);
    expect(await lastMethod.json()).toMatchObject({ code: 11033, message: '这是最后一种登录方式，请先绑定其它方式或设置密码' });

    const anonymousMine = await newContext();
    expect((await anonymousMine.get('/api/auth/identity/mine')).status()).toBe(401);
    await anonymousMine.dispose();
    const events = (await (await admin.get(`/api/audit/security?action=identity.bound&userId=${alice.id}`)).json()).data.list as unknown[];
    expect(events).toHaveLength(1);
    await admin.dispose();
  });

  test('the console offers the enabled platforms on the login page and binds one to the signed-in account', async ({ playwright, page }) => {
    const admin = await playwright.request.newContext({ storageState: authStateFile });
    const headers = await adminHeaders(admin);
    await configure(admin, headers, 'qq', {
      clientId: 'qq-app',
      clientSecret: 'qq-secret',
      enabled: true,
      autoRegister: true,
      endpoints: endpointsFor('qq')
    });
    const username = `e2e-identity-ui-${Date.now()}`;
    expect((await admin.post('/api/users', { headers, data: { username, password: DAY, nickName: '界面绑定', roleIds: [], mustChangePassword: false } })).status()).toBe(201);
    const created = (await usersOf(admin)).find(user => user.username === username)!;

    await page.goto(`${e2eEnv.webBasePath}/sys/identity-provider`);
    await expect(page.getByRole('columnheader', { name: '平台' })).toBeVisible();
    const qqRow = page.getByRole('row').filter({ hasText: 'QQ' }).first();
    await expect(qqRow.getByText('已启用')).toBeVisible();
    await expect(qqRow.getByText('自动注册')).toBeVisible();
    await expect(page.getByText('qq-secret')).toHaveCount(0);

    await page.goto(`${e2eEnv.webBasePath}/account`);
    await expect(page.getByText('还没有绑定第三方账号')).toBeVisible();

    await page.getByRole('button', { name: '绑定 QQ' }).click();
    await expect(page).toHaveURL(/\/qq\/authorize\?/);
    await page.locator('#approve').click();
    await expect(page).toHaveURL(/\/web\/account\?bound=qq/);
    await expect(page.getByRole('row').filter({ hasText: 'QQ' }).first()).toBeVisible();

    await page.getByRole('button', { name: '解绑' }).first().click();
    await page.locator('.el-message-box').getByRole('button', { name: '解绑' }).click();
    await expect(page.getByText('还没有绑定第三方账号')).toBeVisible();

    const anonymous = await playwright.request.newContext({ baseURL: e2eEnv.apiUrl, storageState: { cookies: [], origins: [] } });
    const offered = ((await (await anonymous.get('/api/auth/identity/providers')).json()).data as { provider: string }[]).map(item => item.provider);
    await anonymous.dispose();
    const labels: Record<string, string> = { wechat: '微信', qq: 'QQ', dingtalk: '钉钉', feishu: '飞书' };
    expect(offered).toEqual(['wechat', 'qq', 'dingtalk', 'feishu']);
    for (const provider of offered) {
      await expect(page.getByRole('button', { name: `绑定 ${labels[provider]}` })).toBeVisible();
    }

    expect((await admin.delete(`/api/users/${created.id}`, { headers })).status()).toBe(200);
    await admin.dispose();
  });
});
