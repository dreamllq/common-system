import { createHash } from 'node:crypto';
import { request } from '@playwright/test';
import { e2eEnv } from './config/env';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export default async function globalSetup() {
  const api = await request.newContext({ baseURL: e2eEnv.apiUrl });

  const password = sha256(e2eEnv.adminPassword);
  await api.post('/api/initialization/create-super-admin', { data: { username: e2eEnv.adminUsername, password } });

  const login = await api.post('/api/auth/login', { data: { username: e2eEnv.adminUsername, password } });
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

  await api.dispose();
}
