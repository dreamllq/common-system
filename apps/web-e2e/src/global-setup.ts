import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { request, type APIRequestContext } from '@playwright/test';
import { e2eEnv, wechatAccount, wechatPayMerchant } from './config/env';

const authStateFile = path.resolve(import.meta.dirname, '../.auth/admin.json');

const cookieLogin = { 'x-auth-mode': 'cookie' };
export const wechatPayKeysFile = path.resolve(import.meta.dirname, '../.auth/wechat-pay.json');

const generateKeyPair = () =>
  generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

async function ensureWechatPayMerchant(api: APIRequestContext, headers: Record<string, string>) {
  const merchant = generateKeyPair();
  const platform = generateKeyPair();
  const upload = async (name: string, content: string) => {
    const uploaded = await api.post('/api/file/upload', {
      headers,
      multipart: { file: { name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) } }
    });
    if (!uploaded.ok()) {
      throw new Error(`seed: unable to upload ${name} (${uploaded.status()} ${await uploaded.text()})`);
    }
    return (await uploaded.json()).data.fileId as string;
  };

  const privateKey = await upload('apiclient_key.pem', merchant.privateKey);
  const platformPublicKey = await upload('wechatpay_public_key.pem', platform.publicKey);
  const list = (await (await api.get('/api/weixin/pay', { headers })).json()).data as { id: string; mchid: string }[];
  const existing = list.find(item => item.mchid === wechatPayMerchant.mchid);
  const saved = existing
    ? await api.put(`/api/weixin/pay/${existing.id}`, { headers, data: { ...wechatPayMerchant, privateKey, platformPublicKey } })
    : await api.post('/api/weixin/pay', { headers, data: { ...wechatPayMerchant, privateKey, platformPublicKey } });
  if (!saved.ok()) {
    throw new Error(`seed: unable to save the wechat pay merchant (${saved.status()} ${await saved.text()})`);
  }

  writeFileSync(wechatPayKeysFile, JSON.stringify({ platformPrivateKey: platform.privateKey, apiV3Key: wechatPayMerchant.apiV3Key }));
}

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
    headers: cookieLogin,
    data: { username: e2eEnv.adminUsername, password: e2eEnv.adminPassword }
  });
  if (!login.ok()) {
    throw new Error(`seed: unable to log in as ${e2eEnv.adminUsername} (${login.status()} ${await login.text()})`);
  }
  const expiresIn = (await login.json()).data.expires_in as number;
  const csrfToken = (await api.storageState()).cookies.find(cookie => cookie.name === 'lws_csrf')?.value;
  if (!csrfToken) {
    throw new Error('seed: the login did not set the csrf cookie');
  }
  const headers = { 'x-csrf-token': csrfToken };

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

  await ensureWechatPayMerchant(api, headers);

  mkdirSync(path.dirname(authStateFile), { recursive: true });
  const state = await api.storageState();
  state.origins = [{ origin: e2eEnv.webUrl, localStorage: [{ name: 'lws_auth_expires_at', value: String(Date.now() + expiresIn * 1000) }] }];
  writeFileSync(authStateFile, JSON.stringify(state));

  await api.dispose();
}

export { authStateFile };
