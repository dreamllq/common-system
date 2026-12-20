import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Mock } from 'vitest';
import { randomUUID } from 'crypto';
import { Department } from './department.entity';
import { DepartmentService } from './department.service';

type Row = {
  id: string;
  parentId: string | null;
  name: string;
  sort: number;
  areaCode: string | null;
  isActive: boolean;
};

function createDepartments() {
  const rows: Row[] = [];
  const toEntity = (row: Row): Department =>
    ({
      ...row,
      parent: row.parentId
        ? toEntity(rows.find((candidate) => candidate.id === row.parentId)!)
        : null,
    }) as unknown as Department;
  const repository = {
    rows,
    find: vi.fn(async () => rows.map(toEntity)),
    findOne: vi.fn(async ({ where }: { where: { id: string } }) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      return row ? toEntity(row) : null;
    }),
    create: vi.fn((data: Partial<Department>) => ({ ...data })),
    save: vi.fn(async (entity: Department) => {
      const row: Row = {
        id: entity.id ?? randomUUID(),
        parentId: entity.parent?.id ?? null,
        name: entity.name ?? '',
        sort: entity.sort ?? 0,
        areaCode: entity.areaCode ?? null,
        isActive: entity.isActive ?? true,
      };
      const index = rows.findIndex((candidate) => candidate.id === row.id);
      if (index === -1) {
        rows.push(row);
      } else {
        rows[index] = row;
      }
      return toEntity(row);
    }),
    delete: vi.fn(async (id: string) => {
      const index = rows.findIndex((row) => row.id === id);
      if (index > -1) {
        rows.splice(index, 1);
      }
    }),
  };
  return repository;
}

function createUsers(deptIds: string[]) {
  const builder = {
    select: vi.fn(() => builder),
    addSelect: vi.fn(() => builder),
    where: vi.fn(() => builder),
    groupBy: vi.fn(() => builder),
    getRawMany: vi.fn(async () => {
      const counts = new Map<string, number>();
      for (const deptId of deptIds) {
        counts.set(deptId, (counts.get(deptId) ?? 0) + 1);
      }
      return [...counts].map(([deptId, count]) => ({
        deptId,
        count: String(count),
      }));
    }),
  };
  return {
    createQueryBuilder: vi.fn(() => builder),
    count: vi.fn(
      async ({ where }: { where: { deptId: string } }) =>
        deptIds.filter((id) => id === where.deptId).length,
    ),
  };
}

describe('DepartmentService', () => {
  let departments: ReturnType<typeof createDepartments>;
  let users: ReturnType<typeof createUsers>;
  let service: DepartmentService;

  beforeEach(async () => {
    departments = createDepartments();
    users = createUsers([]);
    service = new DepartmentService(departments as any, users as any);
    await service.create({ name: '总部' });
    await service.create({
      name: '研发中心',
      parentId: departments.rows[0].id,
      sort: 2,
    });
    await service.create({
      name: '华东区',
      parentId: departments.rows[0].id,
      sort: 1,
      areaCode: '310000',
    });
    await service.create({ name: '平台组', parentId: departments.rows[1].id });
  });

  const idOf = (name: string) =>
    departments.rows.find((row) => row.name === name)!.id;

  const collect = (nodes: Department[]): Department[] =>
    nodes.flatMap((node) => [node, ...collect(node.children ?? [])]);

  describe('findTree', () => {
    it('returns the tree with siblings ordered by sort and the member count of every node', async () => {
      users = createUsers([idOf('华东区'), idOf('华东区'), idOf('总部')]);
      service = new DepartmentService(departments as any, users as any);

      const tree = await service.findTree();

      expect(tree.map((node) => node.name)).toEqual(['总部']);
      expect(tree[0].children.map((node) => node.name)).toEqual([
        '华东区',
        '研发中心',
      ]);
      expect(tree[0].children[0]).toMatchObject({
        areaCode: '310000',
        memberCount: 2,
        parent: { id: tree[0].id },
      });
      expect(tree[0].children[1].children.map((node) => node.name)).toEqual([
        '平台组',
      ]);
      expect(tree[0]).toMatchObject({ memberCount: 1, parent: null });
      expect(tree[0].children[1].children[0].memberCount).toBe(0);
      expect(JSON.parse(JSON.stringify(tree)).length).toBe(1);
    });

    it('keeps several root departments apart', async () => {
      await service.create({ name: '分公司', sort: 5 });

      const tree = await service.findTree();

      expect(tree.map((node) => node.name)).toEqual(['总部', '分公司']);
      expect(tree[1]).toMatchObject({ parent: null, children: [] });
    });
  });

  describe('create', () => {
    it('creates a root department and a child under an active parent', async () => {
      const root = await service.create({ name: '  分公司 ' });
      const child = await service.create({
        name: '财务部',
        parentId: root.id,
        sort: 3,
        areaCode: ' 110000 ',
      });

      expect(root).toMatchObject({
        name: '分公司',
        parent: null,
        sort: 0,
        isActive: true,
      });
      expect(child).toMatchObject({
        name: '财务部',
        sort: 3,
        areaCode: '110000',
        parent: { id: root.id },
      });
    });

    it('refuses an unknown or disabled parent', async () => {
      await expect(
        service.create({ name: '新部门', parentId: 'missing' }),
      ).rejects.toMatchObject({ response: { message: '部门不存在' } });

      await service.update(idOf('研发中心'), { isActive: false });
      await expect(
        service.create({ name: '新部门', parentId: idOf('研发中心') }),
      ).rejects.toMatchObject({
        response: { message: '部门已停用，不能再归入成员或下级部门' },
      });
    });

    it('refuses a name that is already used by a sibling but allows it elsewhere', async () => {
      await expect(
        service.create({ name: '平台组', parentId: idOf('研发中心') }),
      ).rejects.toMatchObject({
        response: { message: '同一上级下已存在同名部门' },
      });

      await expect(
        service.create({ name: '平台组', parentId: idOf('华东区') }),
      ).resolves.toMatchObject({ name: '平台组' });
      await expect(service.create({ name: '总部' })).rejects.toMatchObject({
        response: { message: '同一上级下已存在同名部门' },
      });
    });
  });

  describe('update', () => {
    it('renames, reorders, re-regions and deactivates a department', async () => {
      const updated = await service.update(idOf('华东区'), {
        name: '华东大区',
        sort: 9,
        areaCode: null,
        isActive: false,
      });

      expect(updated).toMatchObject({
        name: '华东大区',
        sort: 9,
        areaCode: null,
        isActive: false,
      });
    });

    it('moves a department with its sub tree below another branch and back to the root', async () => {
      await service.create({ name: '后端组', parentId: idOf('研发中心') });
      const moved = await service.update(idOf('研发中心'), {
        parentId: idOf('华东区'),
      });

      expect(moved).toMatchObject({ parent: { id: idOf('华东区') } });
      const tree = await service.findTree();
      const east = collect(tree).find((node) => node.name === '华东区')!;
      expect(
        collect(east.children)
          .map((node) => node.name)
          .sort(),
      ).toEqual(['后端组', '平台组', '研发中心']);
      await expect(
        service.update(idOf('研发中心'), { parentId: null }),
      ).resolves.toMatchObject({ parent: null });
      expect((await service.findTree()).map((node) => node.name)).toEqual([
        '总部',
        '研发中心',
      ]);
    });

    it('refuses to move a department below itself or one of its own descendants', async () => {
      const root = idOf('总部');
      await expect(
        service.update(root, { parentId: root }),
      ).rejects.toMatchObject({
        response: { message: '不能把部门移动到它自己下面' },
      });
      await expect(
        service.update(root, { parentId: idOf('平台组') }),
      ).rejects.toMatchObject({
        response: { message: '不能把部门移动到它自己的下级部门下面' },
      });
    });

    it('checks the new name against the siblings of the target parent', async () => {
      await expect(
        service.update(idOf('平台组'), {
          name: '华东区',
          parentId: idOf('总部'),
        }),
      ).rejects.toMatchObject({
        response: { message: '同一上级下已存在同名部门' },
      });
      await expect(
        service.update(idOf('平台组'), {
          name: '平台组',
          parentId: idOf('总部'),
        }),
      ).resolves.toBeDefined();
    });

    it('rejects an unknown department', async () => {
      await expect(
        service.update('missing', { name: 'x' }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe('remove', () => {
    it('refuses a department that still has sub departments or members', async () => {
      await expect(service.remove(idOf('研发中心'))).rejects.toMatchObject({
        response: { message: '请先删除或移走该部门的下级部门' },
      });

      users = createUsers([idOf('平台组')]);
      service = new DepartmentService(departments as any, users as any);
      await expect(service.remove(idOf('平台组'))).rejects.toMatchObject({
        response: { message: '请先把该部门的成员移到其他部门' },
      });

      expect(departments.delete).not.toHaveBeenCalled();
    });

    it('deletes an empty leaf department', async () => {
      await service.remove(idOf('平台组'));

      expect(departments.rows.some((row) => row.name === '平台组')).toBe(false);
    });
  });

  describe('descendantsOf', () => {
    it('lists every level below a department and nothing else', async () => {
      await service.create({ name: '后端组', parentId: idOf('平台组') });

      const names = (await service.descendantsOf(idOf('研发中心'))).map(
        (node) => node.name,
      );

      expect(names.sort()).toEqual(['后端组', '平台组']);
      expect(await service.descendantsOf(idOf('华东区'))).toEqual([]);
    });
  });

  it('lists every department with its parent, ordered by sort and name', async () => {
    const all: Department[] = await service.findAll();

    expect(all.map((department) => department.name)).toEqual([
      '总部',
      '华东区',
      '研发中心',
      '平台组',
    ]);
    expect(
      all.find((department) => department.name === '平台组')!.parent,
    ).toMatchObject({ name: '研发中心' });
  });

  describe('assertAssignable', () => {
    it('returns the department when it exists and is active', async () => {
      await expect(
        service.assertAssignable(idOf('华东区')),
      ).resolves.toMatchObject({ name: '华东区' });
    });
  });

  it('counts the members of each department in one grouped query', async () => {
    users = createUsers([idOf('总部')]);
    service = new DepartmentService(departments as any, users as any);

    await service.findTree();

    expect(users.createQueryBuilder).toHaveBeenCalledTimes(1);
    expect((users.createQueryBuilder as Mock).mock.calls[0][0]).toBe('user');
  });
});
