import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { request, type APIRequestContext } from '@playwright/test';
import { e2eEnv, wechatAccount } from './config/env';

const authStateFile = path.resolve(import.meta.dirname, '../.auth/admin.json');

async function ensureWechatOfficialAccount(api: APIRequestContext, headers: Record<string, string>) {
  const listApps = async () => ((await (await api.get('/api/weixin', { headers })).json()).data as { id: string; appid: string }[]);

  let app = (await listApps()).find(item => item.appid === wechatAccount.appid);
  if (!app) {
    const created = await api.post('/api/weixin', {
      headers,
      data: { name: wechatAccount.name, appid: wechatAccount.appid, appSecret: wechatAccount.appSecret, appType: 'official_account' }
    });
    if (!created.ok()) {
      throw new Error(`seed: unable to create the wechat app (${created.status()} ${await created.text()})`);
    }
    app = (await listApps()).find(item => item.appid === wechatAccount.appid);
  }
  if (!app) {
    throw new Error(`seed: the wechat app ${wechatAccount.appid} is missing after creation`);
  }

  const loaded = await api.get(`/api/weixin/official-account-config/weixin/${app.id}`, { headers });
  if (!loaded.ok()) {
    throw new Error(`seed: unable to load the official account config (${loaded.status()} ${await loaded.text()})`);
  }
  const config = (await loaded.json()).data as { id: string };

  const updated = await api.put(`/api/weixin/official-account-config/${config.id}`, {
    headers,
    data: { token: wechatAccount.notifyToken, encodingAesKey: wechatAccount.encodingAesKey, checkSignature: true }
  });
  if (!updated.ok()) {
    throw new Error(`seed: unable to configure the official account (${updated.status()} ${await updated.text()})`);
  }
}

export default async function globalSetup() {
  const api = await request.newContext({ baseURL: e2eEnv.apiUrl });

  await api.post('/api/initialization/create-super-admin', {
    data: { username: e2eEnv.adminUsername, password: e2eEnv.adminPassword }
  });

  const login = await api.post('/api/auth/login', {
    data: { username: e2eEnv.adminUsername, password: e2eEnv.adminPassword }
  });
  if (!login.ok()) {
    throw new Error(`seed: unable to log in as ${e2eEnv.adminUsername} (${login.status()} ${await login.text()})`);
  }
  const token = (await login.json()).data.access_token as string;
  const headers = { Authorization: `Bearer ${token}` };

  const session = await api.get('/api/session/user', { headers });
  const user = (await session.json()).data as { id: string; isSuper: boolean };
  if (!user.isSuper) {
    throw new Error(`seed: ${e2eEnv.adminUsername} is not a super administrator`);
  }

  const update = await api.put(`/api/users/${user.id}`, {
    headers,
    data: { roleIds: [], username: e2eEnv.adminUsername, nickName: e2eEnv.adminNickName }
  });
  if (!update.ok()) {
    throw new Error(`seed: unable to name the admin user (${update.status()} ${await update.text()})`);
  }

  await ensureWechatOfficialAccount(api, headers);

  mkdirSync(path.dirname(authStateFile), { recursive: true });
  writeFileSync(authStateFile, JSON.stringify({
    cookies: [],
    origins: [
      {
        origin: e2eEnv.webUrl,
        localStorage: [{ name: 'token', value: token }]
      }
    ]
  }));

  await api.dispose();
}

export { authStateFile };
