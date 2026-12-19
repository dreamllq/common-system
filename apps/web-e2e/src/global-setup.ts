import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { request } from '@playwright/test';
import { e2eEnv } from './config/env';

const authStateFile = path.resolve(import.meta.dirname, '../.auth/admin.json');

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
