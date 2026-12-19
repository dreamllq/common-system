import { expect, test, type APIRequestContext } from '@playwright/test';
import { e2eEnv } from './config/env';

type Group = { id: string; name: string; children?: Group[] };
type Node = { id: string; name: string };

const loginHeaders = async (api: APIRequestContext) => {
  const login = await api.post('/api/auth/login', { data: { username: e2eEnv.adminUsername, password: e2eEnv.adminPassword } });
  return { Authorization: `Bearer ${(await login.json()).data.access_token as string}` };
};

const names = (nodes: Node[]) => nodes.map(node => node.name);

test.describe('@smoke', () => {
  test('keeps the good group tree readable and writable through the api', async ({ request }) => {
    const headers = await loginHeaders(request);
    const list = async () => ((await (await request.get('/api/mall/good-group', { headers })).json()).data as Node[]);
    const create = async (name: string, parentId?: string) => {
      const response = await request.post('/api/mall/good-group', { headers, data: { name, headimg: 'https://a.test/group.png', parentId } });
      expect(response.status()).toBe(201);
      return (await list()).find(group => group.name === name)!;
    };
    const tree = async () => (await (await request.get('/api/mall/good-group/tree', { headers })).json()).data as Group[];
    const stamp = Date.now();
    const rootName = `e2e-root-${stamp}`;
    const childName = `e2e-child-${stamp}`;
    const leafName = `e2e-leaf-${stamp}`;
    const shape = (groups: Group[]): unknown =>
      groups
        .filter(group => group.name.startsWith('e2e-'))
        .map(group => ({ name: group.name, children: shape(group.children ?? []) }));
    expect(shape(await tree())).toEqual([]);

    const root = await create(rootName);
    const child = await create(childName, root.id);
    const leaf = await create(leafName, child.id);

    expect(shape(await tree())).toEqual([{ name: rootName, children: [{ name: childName, children: [{ name: leafName, children: [] }] }] }]);

    const renamed = `e2e-leaf-renamed-${stamp}`;
    const update = await request.put(`/api/mall/good-group/${leaf.id}`, { headers, data: { name: renamed, headimg: 'https://a.test/group.png' } });
    expect(update.status()).toBe(200);
    expect(shape(await tree())).toEqual([{ name: rootName, children: [{ name: childName, children: [{ name: renamed, children: [] }] }] }]);

    expect((await request.delete(`/api/mall/good-group/${leaf.id}`, { headers })).status()).toBe(200);
    expect(shape(await tree())).toEqual([{ name: rootName, children: [{ name: childName, children: [] }] }]);

    await request.delete(`/api/mall/good-group/${child.id}`, { headers });
    await request.delete(`/api/mall/good-group/${root.id}`, { headers });
    expect(shape(await tree())).toEqual([]);
  });

  test('keeps the file tree writable in the root and inside folders', async ({ request }) => {
    const headers = await loginHeaders(request);
    const stamp = Date.now();
    const folderName = `e2e-folder-${stamp}`;
    const subfolderName = `e2e-subfolder-${stamp}`;
    const createFolder = (name: string, parentId: string) =>
      request.post('/api/fs', { headers, data: { name, parentId, pathType: 'dir' } });
    const children = async (parentId: string) =>
      ((await (await request.get(`/api/fs/children/${parentId}`, { headers })).json()).data as Node[]).filter(node =>
        node.name.startsWith('e2e-')
      );

    expect((await createFolder(folderName, 'null')).status()).toBe(201);
    const folder = (await children('null')).find(node => node.name === folderName)!;

    expect((await createFolder(subfolderName, folder.id)).status()).toBe(201);
    const subfolder = (await children(folder.id)).find(node => node.name === subfolderName)!;

    expect((await createFolder(subfolderName, folder.id)).status()).toBe(201);
    expect(names(await children(folder.id)).sort()).toEqual([subfolderName, `${subfolderName} 2`].sort());

    const parents = (await (await request.get(`/api/fs/${subfolder.id}/parents`, { headers })).json()).data as Node[];
    expect(names(parents)).toEqual([folderName]);

    expect((await request.delete(`/api/fs/${folder.id}`, { headers })).status()).toBe(200);
    expect(names(await children('null'))).toEqual([]);
    const everything = (await (await request.get('/api/fs', { headers })).json()).data as Node[];
    expect(everything.filter(node => node.name.startsWith('e2e-'))).toEqual([]);
  });
});
