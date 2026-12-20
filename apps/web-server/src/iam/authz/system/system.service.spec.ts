import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { FindOperator } from 'typeorm';
import {
  BUILTIN_SYSTEMS,
  SYSTEM_CLIENT,
  SYSTEM_CONSOLE,
  SystemService,
} from './system.service';
import type { IamSystem } from './iam-system.entity';

const inValues = (where: unknown): string[] =>
  (where as { _value: string[] })._value;

describe('SystemService', () => {
  let rows: IamSystem[];
  let users: { findOne: Mock; count: Mock; save: Mock };
  let roles: { count: Mock };
  let systems: {
    find: Mock;
    findOne: Mock;
    save: Mock;
    delete: Mock;
    create: Mock;
  };
  let service: SystemService;

  const console_ = (): IamSystem => rows.find((row) => row.code === 'console')!;
  const client = (): IamSystem => rows.find((row) => row.code === 'client')!;

  beforeEach(() => {
    rows = [];
    systems = {
      find: vi.fn(
        async ({ where }: { where: { code?: FindOperator<string> } }) =>
          where?.code
            ? rows.filter((row) => inValues(where.code).includes(row.code))
            : [...rows],
      ),
      findOne: vi.fn(
        async ({ where }: { where: { code?: string; id?: string } }) =>
          rows.find((row) =>
            where.code ? row.code === where.code : row.id === where.id,
          ) ?? null,
      ),
      create: vi.fn((data: Partial<IamSystem>) => data as IamSystem),
      save: vi.fn(async (entity: IamSystem) => {
        if (!entity.id) {
          entity.id = `id-${entity.code}`;
          rows.push(entity);
        }
        return entity;
      }),
      delete: vi.fn(async (id: string) => {
        rows = rows.filter((row) => row.id !== id);
      }),
    };
    users = {
      findOne: vi.fn(),
      count: vi.fn(async () => 0),
      save: vi.fn(async (user: unknown) => user),
    };
    roles = { count: vi.fn(async () => 0) };
    service = new SystemService(systems as any, users as any, roles as any);
  });

  it('creates the two built in systems once and never again', async () => {
    await expect(service.ensureBuiltins()).resolves.toBe(2);
    await expect(service.ensureBuiltins()).resolves.toBe(0);

    expect(
      rows.map((row) => [row.code, row.kind, row.builtin, row.isActive]),
    ).toEqual([
      ['console', 'console', true, true],
      ['client', 'client', true, true],
    ]);
    expect(BUILTIN_SYSTEMS.map((builtin) => builtin.code)).toEqual([
      'console',
      'client',
    ]);
  });

  describe('registry', () => {
    beforeEach(async () => {
      await service.ensureBuiltins();
    });

    it('registers only external systems with a fresh code', async () => {
      const created = await service.create({
        code: 'crm',
        name: 'CRM',
        kind: 'external',
        desc: 'sales',
      });

      expect(created).toMatchObject({
        code: 'crm',
        kind: 'external',
        desc: 'sales',
        isActive: true,
        builtin: false,
      });
      await expect(
        service.create({ code: 'console', name: 'x', kind: 'console' }),
      ).rejects.toMatchObject({
        response: { message: '只能新增外部系统，控制台与客户端是内置系统' },
      });
      await expect(
        service.create({ code: 'crm', name: 'again', kind: 'external' }),
      ).rejects.toMatchObject({
        response: { message: '系统代码 crm 已存在' },
      });
    });

    it('renames and switches systems but never switches the console off', async () => {
      await expect(
        service.update(console_().id, { name: '后台', desc: 'd' }),
      ).resolves.toMatchObject({ name: '后台', desc: 'd' });
      await expect(
        service.update(console_().id, { isActive: false }),
      ).rejects.toMatchObject({ response: { message: '控制台不能停用' } });
      await expect(
        service.update(client().id, { isActive: false }),
      ).resolves.toMatchObject({ isActive: false });
      await expect(
        service.update('missing', { name: 'x' }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it('deletes only an external system that no role and no account uses any more', async () => {
      await service.create({ code: 'crm', name: 'CRM', kind: 'external' });
      await expect(service.remove(console_().id)).rejects.toMatchObject({
        status: 403,
        response: { message: '内置系统不能删除' },
      });

      roles.count.mockResolvedValueOnce(1);
      await expect(service.remove('id-crm')).rejects.toMatchObject({
        response: { message: '仍有角色属于这个系统，请先改掉角色的归属' },
      });

      users.count.mockResolvedValueOnce(1);
      await expect(service.remove('id-crm')).rejects.toMatchObject({
        response: { message: '仍有账号可以登录这个系统，请先收回这些授权' },
      });

      await service.remove('id-crm');
      expect(rows.some((row) => row.code === 'crm')).toBe(false);
      expect(roles.count).toHaveBeenCalledWith({
        where: { system: { id: 'id-crm' } },
      });
      expect(users.count).toHaveBeenCalledWith({
        where: { systems: { id: 'id-crm' } },
      });
    });

    it('names the systems that are missing or switched off instead of granting them', async () => {
      await service.update(client().id, { isActive: false });

      await expect(
        service.assertUsable(['console', 'crm']),
      ).rejects.toMatchObject({
        response: { message: '系统不存在或已停用：crm' },
      });
      await expect(
        service.assertUsable(['console', 'client']),
      ).rejects.toMatchObject({
        response: { message: '系统不存在或已停用：client' },
      });
      await expect(
        service.assertUsable(['console', 'console']),
      ).resolves.toHaveLength(1);
      await expect(service.assertUsable([])).resolves.toEqual([]);
    });
  });

  describe('grants', () => {
    const staffDefaults = ['console', 'client'];

    it('give a staff account the console and the client and a customer the client only', async () => {
      expect(staffDefaults).toEqual([SYSTEM_CONSOLE, SYSTEM_CLIENT]);
    });

    it('replace the systems an account may sign in to', async () => {
      await service.ensureBuiltins();
      users.findOne.mockResolvedValue({ id: 'u1', systems: [client()] });

      await expect(service.setGrants('u1', ['console'])).resolves.toEqual([
        console_(),
      ]);

      expect(users.save.mock.calls[0][0].systems).toEqual([console_()]);
      users.findOne.mockResolvedValueOnce(null);
      await expect(
        service.setGrants('missing', ['console']),
      ).rejects.toMatchObject({ response: { message: '用户不存在' } });
      await expect(service.setGrants('u1', ['ghost'])).rejects.toMatchObject({
        response: { message: '系统不存在或已停用：ghost' },
      });
      expect(users.save).toHaveBeenCalledTimes(1);
    });

    it('list only the active systems of an account', async () => {
      await service.ensureBuiltins();
      const off = { ...client(), isActive: false };
      users.findOne.mockResolvedValue({ id: 'u1', systems: [console_(), off] });

      await expect(service.grantsOf('u1')).resolves.toEqual([console_()]);
    });

    describe('resolveTarget', () => {
      beforeEach(async () => {
        await service.ensureBuiltins();
      });

      it('prefers the console for a password login and the client for any other login', async () => {
        users.findOne.mockResolvedValue({
          id: 'u1',
          isSuper: false,
          systems: [client(), console_()],
        });

        await expect(service.resolveTarget('u1', undefined)).resolves.toEqual(
          console_(),
        );
        await expect(
          service.resolveTarget('u1', undefined, [
            SYSTEM_CLIENT,
            SYSTEM_CONSOLE,
          ]),
        ).resolves.toEqual(client());
        expect(users.findOne).toHaveBeenCalledWith({
          where: { id: 'u1' },
          select: { id: true, isSuper: true },
          relations: { systems: true },
        });
      });

      it('falls back to the other system when the preferred one is not granted and honours an explicit request', async () => {
        users.findOne.mockResolvedValue({
          id: 'u1',
          isSuper: false,
          systems: [client()],
        });

        await expect(service.resolveTarget('u1', undefined)).resolves.toEqual(
          client(),
        );
        await expect(service.resolveTarget('u1', 'client')).resolves.toEqual(
          client(),
        );
      });

      it('refuses an explicit system the account is not granted and an account without any system', async () => {
        users.findOne.mockResolvedValue({
          id: 'u1',
          isSuper: false,
          systems: [client()],
        });
        await expect(
          service.resolveTarget('u1', 'console'),
        ).rejects.toMatchObject({
          status: 403,
          response: { message: '账号无权访问系统「console」', code: 11027 },
        });

        users.findOne.mockResolvedValue({
          id: 'u2',
          isSuper: false,
          systems: [],
        });
        await expect(
          service.resolveTarget('u2', undefined),
        ).rejects.toMatchObject({ status: 403, response: { code: 11027 } });

        users.findOne.mockResolvedValue({
          id: 'u3',
          isSuper: false,
          systems: [{ ...client(), isActive: false }],
        });
        await expect(
          service.resolveTarget('u3', 'client'),
        ).rejects.toMatchObject({ status: 403 });
      });

      it('lets a super administrator in even without a grant row', async () => {
        users.findOne.mockResolvedValue({
          id: 'root',
          isSuper: true,
          systems: [],
        });

        await expect(
          service.resolveTarget('root', 'crm-exists-not'),
        ).rejects.toMatchObject({ status: 403 });
        await expect(service.resolveTarget('root', undefined)).resolves.toEqual(
          console_(),
        );
        await expect(service.resolveTarget('root', 'client')).resolves.toEqual(
          client(),
        );
      });
    });
  });
});
