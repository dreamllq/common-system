import { FindOperator } from 'typeorm';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { SmsService } from 'src/sms/sms.service';
import { SmsTypeEnum } from 'src/sms/types';
import { WeixinMiniProgramService } from 'src/weixin-platform/weixin-mini-program/weixin-mini-program.service';
import { WeixinPlatformUserService } from 'src/weixin-platform/weixin-platform-user/weixin-platform-user.service';
import { RolesService } from 'src/roles/roles.service';
import { Address } from 'src/address/address.entity';
import { WeixinPlatformUser } from 'src/weixin-platform/weixin-platform-user/weixin-platform-user.entity';
import { Password } from './password.entity';
import { User } from './user.entity';
import { UsersService } from './users.service';
import { DataScopeService, type ScopeConstraint } from 'src/iam/authz/data-scope.service';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';
import type { EffectiveScope } from 'src/iam/authz/abac/scope';

vi.mock('src/common/password-hash', () => ({
  hashPassword: vi.fn(async (plain: string) => `hashed(${plain})`),
  verifyPassword: vi.fn(),
  needsRehash: vi.fn(),
  isArgon2Hash: vi.fn(),
  sha256Hex: vi.fn()
}));

import { hashPassword, verifyPassword } from 'src/common/password-hash';

describe('UsersService', () => {
  let usersRepository: { find: Mock; findOne: Mock; findOneBy: Mock; findAndCount: Mock; save: Mock; delete: Mock };
  let passwordRepository: { save: Mock; delete: Mock; update: Mock };
  let authSessionService: { revokeAll: Mock; invalidateAccountStatus: Mock };
  let passwordPolicyService: { validate: Mock; assertNotReused: Mock; record: Mock; forget: Mock };
  let audit: { record: Mock };
  let permissionCache: { invalidateUser: Mock };
  let departmentsService: { assertAssignable: Mock };
  let loginProtection: { recordFailure: Mock };
  let rolesService: { findByIds: Mock };
  let weixinPlatformUserService: { remove: Mock; getByAppidAndCode: Mock; bindUser: Mock };
  let smsService: { checkValidCode: Mock };
  let weixinMiniProgramService: { getPhoneNumber: Mock };
  let manager: Record<string, Mock>;
  let service: UsersService;
  let departments: { descendantsOf: Mock };
  let dataScope: DataScopeService;
  let systems: { setGrants: Mock; grantDefaults: Mock; grantsOf: Mock };

  const entityTable = new Map<any, string>([
    [User, 'user'],
    [Password, 'password'],
    [Address, 'address'],
    [WeixinPlatformUser, 'weixinPlatformUser']
  ]);

  beforeEach(() => {
    usersRepository = {
      find: vi.fn(),
      findOne: vi.fn(),
      findOneBy: vi.fn(),
      findAndCount: vi.fn(),
      save: vi.fn(arg => arg),
      delete: vi.fn()
    };
    passwordRepository = { save: vi.fn(arg => arg), delete: vi.fn(), update: vi.fn() };
    rolesService = { findByIds: vi.fn() };
    authSessionService = { revokeAll: vi.fn().mockResolvedValue(1), invalidateAccountStatus: vi.fn() };
    passwordPolicyService = { validate: vi.fn(), assertNotReused: vi.fn(), record: vi.fn(), forget: vi.fn() };
    audit = { record: vi.fn(async () => undefined) };
    permissionCache = { invalidateUser: vi.fn() };
    departmentsService = { assertAssignable: vi.fn() };
    loginProtection = { recordFailure: vi.fn(async () => ({ locked: false })) };
    weixinPlatformUserService = { remove: vi.fn(), getByAppidAndCode: vi.fn(), bindUser: vi.fn() };
    smsService = { checkValidCode: vi.fn() };
    weixinMiniProgramService = { getPhoneNumber: vi.fn() };

    const managerRepos: Record<string, Record<string, Mock>> = {
      user: { findOne: vi.fn(), delete: vi.fn(), update: vi.fn() },
      password: { delete: vi.fn(), save: vi.fn(async (entity) => ({ ...entity, id: 'p-new' })) },
      address: { delete: vi.fn() },
      weixinPlatformUser: { delete: vi.fn() }
    };
    manager = {
      getRepository: vi.fn((entity: any) => managerRepos[entityTable.get(entity) || entity])
    };
    const dataSource = {
      transaction: vi.fn(async (cb: (mgr: any) => Promise<any>) => cb(manager))
    };

    departments = { descendantsOf: vi.fn().mockResolvedValue([]) };
    dataScope = new DataScopeService(departments as any);
    systems = { setGrants: vi.fn(async () => []), grantDefaults: vi.fn(async () => []), grantsOf: vi.fn(async () => []) };
    service = new UsersService(
      usersRepository as any,
      authSessionService as any,
      passwordPolicyService as any,
      audit as any,
      permissionCache as any,
      departmentsService as any,
      loginProtection as any,
      passwordRepository as any,
      rolesService as any,
      weixinPlatformUserService as any,
      smsService as any,
      weixinMiniProgramService as any,
      dataSource as any,
      dataScope as any,
      systems as any
    );
    (hashPassword as Mock).mockClear();
    (hashPassword as Mock).mockImplementation(async (plain: string) => `hashed(${plain})`);
    (verifyPassword as Mock).mockReset();
  });

  describe('findOne', () => {
    it('loads roles with their resources by default', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1' });

      await expect(service.findOne('u1')).resolves.toEqual({ id: 'u1' });
      expect(usersRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'u1' },
        relations: { roles: { resources: true }, dept: true, systems: true }
      });
    });

    it('accepts custom relations', async () => {
      await service.findOne('u1', { relations: { weixinPlatformUsers: { weixin: true } } });

      expect(usersRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'u1' },
        relations: { weixinPlatformUsers: { weixin: true } }
      });
    });
  });

  describe('isSuper', () => {
    it('is true only for super administrators', async () => {
      usersRepository.findOneBy.mockResolvedValueOnce({ id: 'u1', isSuper: true });
      usersRepository.findOneBy.mockResolvedValueOnce(null);

      await expect(service.isSuper('u1')).resolves.toBe(true);
      await expect(service.isSuper('u2')).resolves.toBe(false);
      expect(usersRepository.findOneBy).toHaveBeenLastCalledWith({ id: 'u2', isSuper: true });
    });
  });

  describe('create', () => {
    it('stores an argon2 hash of the password and a clean profile', async () => {
      rolesService.findByIds.mockResolvedValue([{ id: 'r1' }]);

      const user = await service.create({
        username: 'alice',
        nickName: 'Alice',
        password: 'secret',
        mobile: '13800000000',
        headimg: 'a.png',
        roleIds: ['r1']
      });

      expect(hashPassword).toHaveBeenCalledWith('secret');
      expect(passwordRepository.save).toHaveBeenCalledWith(expect.objectContaining({ password: 'hashed(secret)' }));
      expect(user).toBeInstanceOf(User);
      expect(user).toMatchObject({
        username: 'alice',
        nickName: 'Alice',
        mobile: '13800000000',
        headimg: 'a.png',
        isSuper: false
      });
      expect(user.roles).toEqual([{ id: 'r1' }]);
    });

    it('never exposes the password record to the caller', async () => {
      rolesService.findByIds.mockResolvedValue([]);
      usersRepository.save.mockImplementation(async (entity: User) => ({
        ...entity,
        id: 'new-1',
        password: entity.password
      }));

      const user = await service.create({ username: 'alice', password: 'secret' });

      expect(user).not.toHaveProperty('password');
    });

    it('makes an account created by an administrator a staff member that has to change its password on first login', async () => {
      rolesService.findByIds.mockResolvedValue([]);

      const user = await service.create({ username: 'alice', password: 'secret' });

      expect(user).toMatchObject({ kind: 'staff', deptId: null, mustChangePassword: true });
    });

    it('puts the account into the requested active department', async () => {
      rolesService.findByIds.mockResolvedValue([]);
      departmentsService.assertAssignable.mockResolvedValue({ id: 'd1', name: '研发部' });

      const user = await service.create({ username: 'alice', deptId: 'd1', mustChangePassword: false });

      expect(departmentsService.assertAssignable).toHaveBeenCalledWith('d1');
      expect(user).toMatchObject({ kind: 'staff', deptId: 'd1', mustChangePassword: false });
    });

    it('refuses a department that does not exist or is disabled before anything is stored', async () => {
      rolesService.findByIds.mockResolvedValue([]);
      departmentsService.assertAssignable.mockRejectedValue(new Error('部门已停用'));

      await expect(service.create({ username: 'alice', password: 'secret', deptId: 'd1' })).rejects.toThrow('部门已停用');

      expect(passwordRepository.save).not.toHaveBeenCalled();
      expect(usersRepository.save).not.toHaveBeenCalled();
    });

    it('creates a customer account only without roles and without the forced password change', async () => {
      rolesService.findByIds.mockResolvedValue([]);

      const user = await service.create({ kind: 'customer', mobile: '13800000000', roleIds: [] });

      expect(user).toMatchObject({ kind: 'customer', mustChangePassword: false, roles: [] });
      await expect(service.create({ kind: 'customer', roleIds: ['r1'] })).rejects.toMatchObject({ response: { message: '客户账号不能分配角色' } });
      expect(usersRepository.save).toHaveBeenCalledTimes(1);
    });

  it('falls back to null for optional fields', async () => {
      rolesService.findByIds.mockResolvedValue([]);

      const user = await service.create({});

      expect(passwordRepository.save).toHaveBeenCalledWith(expect.objectContaining({ password: null }));
      expect(user).toMatchObject({ username: null, nickName: null, mobile: null, isSuper: false });
    });

    it('never grants isSuper from the payload', async () => {
      rolesService.findByIds.mockResolvedValue([]);

      await expect(service.create({ isSuper: true })).resolves.toMatchObject({ isSuper: false });
      await expect(service.create({ isSuper: 'yes' })).resolves.toMatchObject({ isSuper: false });
    });
  });

  describe('remove', () => {
    it('removes the addresses, weixin identities, user and password in one transaction', async () => {
      manager.getRepository('user').findOne.mockResolvedValue({
        id: 'u1',
        addresses: [{ id: 'a1' }, { id: 'a2' }],
        weixinPlatformUsers: [{ id: 'w1' }],
        password: { id: 'p1' }
      });

      await service.remove('u1');

      expect(manager.getRepository('user').findOne).toHaveBeenCalledWith({
        where: { id: 'u1' },
        relations: { addresses: true, weixinPlatformUsers: true, password: true }
      });
      expect(manager.getRepository('address').delete).toHaveBeenCalledWith(['a1', 'a2']);
      expect(manager.getRepository('weixinPlatformUser').delete).toHaveBeenCalledWith(['w1']);
      expect(manager.getRepository('user').delete).toHaveBeenCalledWith({ id: 'u1', isSuper: false });
      expect(manager.getRepository('password').delete).toHaveBeenCalledWith('p1');
      expect(authSessionService.revokeAll).toHaveBeenCalledWith('u1', 'account_removed');
      expect(authSessionService.invalidateAccountStatus).toHaveBeenCalledWith('u1');
      expect(passwordPolicyService.forget).toHaveBeenCalledWith('u1');
      expect(permissionCache.invalidateUser).toHaveBeenCalledWith('u1');
    });

    it('does not touch sessions when the account could not be removed', async () => {
      manager.getRepository('user').findOne.mockResolvedValue(null);

      await service.remove('missing').catch(() => undefined);

      expect(authSessionService.revokeAll).not.toHaveBeenCalled();
      expect(permissionCache.invalidateUser).not.toHaveBeenCalled();
    });

    it('skips address and weixin cleanup when the user has none', async () => {
      manager.getRepository('user').findOne.mockResolvedValue({
        id: 'u1',
        addresses: [],
        weixinPlatformUsers: [],
        password: null
      });

      await service.remove('u1');

      expect(manager.getRepository('address').delete).not.toHaveBeenCalled();
      expect(manager.getRepository('weixinPlatformUser').delete).not.toHaveBeenCalled();
      expect(manager.getRepository('password').delete).not.toHaveBeenCalled();
    });

    it('refuses to delete a super administrator', async () => {
      manager.getRepository('user').findOne.mockResolvedValue({
        id: 'u1',
        isSuper: true,
        addresses: [],
        weixinPlatformUsers: [],
        password: { id: 'p1' }
      });

      const error = await service.remove('u1').catch(e => e);

      expect(error.getStatus()).toBe(403);
      expect(manager.getRepository('password').delete).not.toHaveBeenCalled();
    });

    it('rejects an unknown user', async () => {
      manager.getRepository('user').findOne.mockResolvedValue(null);

      const error = await service.remove('missing').catch(e => e);

      expect(error.getStatus()).toBe(400);
    });
  });

  describe('update', () => {
    it('replaces roles and profile fields', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', roles: [{ id: 'old' }] });
      rolesService.findByIds.mockResolvedValue([{ id: 'r1' }]);

      const user = await service.update('u1', {
        roleIds: ['r1'],
        mobile: '13900000000',
        username: 'bob',
        nickName: 'Bob',
        headimg: 'b.png'
      });

      expect(usersRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'u1' },
        relations: { roles: true }
      });
      expect(user).toMatchObject({
        roles: [{ id: 'r1' }],
        mobile: '13900000000',
        username: 'bob',
        nickName: 'Bob',
        headimg: 'b.png'
      });
      expect(permissionCache.invalidateUser).toHaveBeenCalledWith('u1');
    });

    it('rejects an unknown user', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      const error = await service.update('missing', {}).catch(e => e);

      expect(error.getStatus()).toBe(400);
      expect(permissionCache.invalidateUser).not.toHaveBeenCalled();
    });

    it('clears optional fields that are omitted', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', username: 'bob', nickName: 'Bob', mobile: '139' });
      rolesService.findByIds.mockResolvedValue([]);

      await expect(service.update('u1', {})).resolves.toMatchObject({
        username: null,
        nickName: null,
        mobile: null,
        headimg: undefined
      });
    });
  });

  describe('password policy', () => {
    it('refuses a weak password before anything is hashed or stored', async () => {
      passwordPolicyService.validate.mockImplementation(() => {
        throw new Error('too weak');
      });

      await expect(service.create({ username: 'bob', password: '12345678', roleIds: [] })).rejects.toThrow('too weak');

      expect(passwordPolicyService.validate).toHaveBeenCalledWith('12345678', { username: 'bob', mobile: undefined });
      expect(hashPassword).not.toHaveBeenCalled();
      expect(passwordRepository.save).not.toHaveBeenCalled();
    });

    it('records the hash of an accepted password in the history', async () => {
      rolesService.findByIds.mockResolvedValue([]);

      await service.create({ username: 'bob', password: 'Str0ng!pass', mobile: '13800000000', roleIds: [] });

      expect(passwordPolicyService.record.mock.calls[0][1]).toBe('hashed(Str0ng!pass)');
    });

    it('keeps the history when an account is removed', async () => {
      manager.getRepository('user').findOne.mockResolvedValue({ id: 'u1', addresses: [], weixinPlatformUsers: [], password: null });

      await service.remove('u1');

      expect(passwordPolicyService.forget).toHaveBeenCalledWith('u1');
    });

    it('validates a password bound with a username against the account and its history', async () => {
      usersRepository.findOneBy.mockResolvedValue({ id: 'u1', username: null, mobile: '13800000000' });
      passwordRepository.save.mockImplementation(arg => arg);

      await service.bindUsername('u1', 'bob', 'Str0ng!pass');

      expect(passwordPolicyService.validate).toHaveBeenCalledWith('Str0ng!pass', { username: 'bob', mobile: '13800000000' });
      expect(passwordPolicyService.assertNotReused).toHaveBeenCalledWith('u1', 'Str0ng!pass');
      expect(passwordPolicyService.record).toHaveBeenCalledWith('u1', 'hashed(Str0ng!pass)');
      expect(audit.record).toHaveBeenCalledWith(undefined, { action: 'password.changed', result: 'success', userId: 'u1' });
    });

    it('does not touch the password when the policy rejects it', async () => {
      usersRepository.findOneBy.mockResolvedValue({ id: 'u1', username: null, mobile: null });
      passwordPolicyService.validate.mockImplementation(() => {
        throw new Error('too weak');
      });

      await expect(service.bindUsername('u1', 'bob', 'weak')).rejects.toThrow('too weak');

      expect(passwordRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('update account attributes', () => {
    beforeEach(() => {
      rolesService.findByIds.mockResolvedValue([]);
    });

    it('moves the account to another department or out of it', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', roles: [], deptId: 'd1' });
      departmentsService.assertAssignable.mockResolvedValue({ id: 'd2' });

      await expect(service.update('u1', { roleIds: [], deptId: 'd2' })).resolves.toMatchObject({ deptId: 'd2' });
      await expect(service.update('u1', { roleIds: [], deptId: null })).resolves.toMatchObject({ deptId: null });
    });

    it('leaves the department alone when the request does not mention it', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', roles: [], deptId: 'd1' });

      await expect(service.update('u1', { roleIds: [], username: 'bob' })).resolves.toMatchObject({ deptId: 'd1' });

      expect(departmentsService.assertAssignable).not.toHaveBeenCalled();
    });

    it('changes the account type but never turns an account with roles into a customer', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', roles: [], kind: 'customer' });

      await expect(service.update('u1', { roleIds: [], kind: 'staff' })).resolves.toMatchObject({ kind: 'staff' });
      await expect(service.update('u1', { roleIds: ['r1'], kind: 'customer' })).rejects.toMatchObject({
        response: { message: '客户账号不能分配角色' }
      });
    });
  });

  describe('passwords set by an administrator', () => {
    const load = (overrides: Record<string, unknown> = {}) => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', username: 'alice', mobile: '13800000000', password: { id: 'p-old', password: 'hashed(old)' }, ...overrides });
    };

    it('stores the new password, forgets the old one and holds the account back until it is changed', async () => {
      load();

      await service.resetPassword('u1', 'Str0ng!new');

      expect(manager.getRepository('password').save).toHaveBeenCalledWith(expect.objectContaining({ password: 'hashed(Str0ng!new)' }));
      expect(manager.getRepository('user').update).toHaveBeenCalledWith({ id: 'u1' }, { password: { id: 'p-new', password: 'hashed(Str0ng!new)' }, mustChangePassword: true });
      expect(manager.getRepository('password').delete).toHaveBeenCalledWith('p-old');
      expect(passwordPolicyService.record).toHaveBeenCalledWith('u1', 'hashed(Str0ng!new)');
      expect(passwordPolicyService.assertNotReused).toHaveBeenCalledWith('u1', 'Str0ng!new');
      expect(authSessionService.revokeAll).toHaveBeenCalledWith('u1', 'password_reset', undefined);
      expect(audit.record).toHaveBeenCalledWith(undefined, { action: 'password.reset', result: 'success', userId: 'u1', details: { operator: null } });
    });

    it('never resets the password of a super administrator', async () => {
      load({ isSuper: true });

      const error = await service.resetPassword('u1', 'Str0ng!new').catch(e => e);

      expect(error.getStatus()).toBe(403);
      expect(manager.getRepository('password').save).not.toHaveBeenCalled();
      expect(authSessionService.revokeAll).not.toHaveBeenCalled();
    });

    it('refuses a weak or reused password without touching the account', async () => {
      load();
      passwordPolicyService.validate.mockImplementation(() => {
        throw new Error('too weak');
      });

      await expect(service.resetPassword('u1', 'weak')).rejects.toThrow('too weak');

      expect(manager.getRepository('password').save).not.toHaveBeenCalled();
      expect(authSessionService.revokeAll).not.toHaveBeenCalled();
    });

    it('rejects an unknown account', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      const error = await service.resetPassword('missing', 'Str0ng!new').catch(e => e);

      expect(error.getStatus()).toBe(400);
    });
  });

  describe('changePassword', () => {
    const load = (overrides: Record<string, unknown> = {}) => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', username: 'alice', mobile: '13800000000', mustChangePassword: true, password: { id: 'p-old', password: 'hashed(old)' }, ...overrides });
    };

    it('replaces the password, lifts the hold and records whether the change was forced', async () => {
      load();
      (verifyPassword as Mock).mockResolvedValue(true);

      await service.changePassword('u1', 'old', 'Str0ng!new');

      expect(manager.getRepository('user').update).toHaveBeenCalledWith({ id: 'u1' }, { password: { id: 'p-new', password: 'hashed(Str0ng!new)' }, mustChangePassword: false });
      expect(manager.getRepository('password').delete).toHaveBeenCalledWith('p-old');
      expect(passwordPolicyService.record).toHaveBeenCalledWith('u1', 'hashed(Str0ng!new)');
      expect(audit.record).toHaveBeenCalledWith(undefined, { action: 'password.changed', result: 'success', userId: 'u1', details: { forced: true } });
      expect(loginProtection.recordFailure).not.toHaveBeenCalled();
    });

    it('counts a wrong current password towards the login lock and says nothing more than that', async () => {
      load();
      (verifyPassword as Mock).mockResolvedValue(false);

      const error = await service.changePassword('u1', 'wrong', 'Str0ng!new').catch(e => e);

      expect(error.getResponse()).toEqual({ message: '原密码错误', code: 11022 });
      expect(loginProtection.recordFailure).toHaveBeenCalledTimes(1);
      expect(loginProtection.recordFailure.mock.calls[0][1]).toBe('wrong current password');
      expect(audit.record).toHaveBeenCalledWith(undefined, { action: 'password.changed', result: 'failure', userId: 'u1', reason: 'wrong password' });
      expect(manager.getRepository('password').save).not.toHaveBeenCalled();
    });

    it('tells an account without a password to bind a username first', async () => {
      load({ password: null });

      await expect(service.changePassword('u1', 'old', 'Str0ng!new')).rejects.toMatchObject({ response: { message: '当前账号未设置密码，请先绑定用户名和密码' } });

      expect(verifyPassword).not.toHaveBeenCalled();
    });

    it('refuses a new password that was used recently', async () => {
      load();
      (verifyPassword as Mock).mockResolvedValue(true);
      passwordPolicyService.assertNotReused.mockRejectedValue(new Error('reused'));

      await expect(service.changePassword('u1', 'old', 'Str0ng!new')).rejects.toThrow('reused');

      expect(manager.getRepository('password').save).not.toHaveBeenCalled();
    });
  });

  describe('update account state', () => {
    beforeEach(() => {
      rolesService.findByIds.mockResolvedValue([]);
    });

    it('revokes every session of a user that gets disabled', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', isActive: true, isSuper: false, roles: [] });

      await service.update('u1', { roleIds: [], isActive: false });

      expect(usersRepository.save.mock.calls[0][0]).toMatchObject({ isActive: false });
      expect(authSessionService.invalidateAccountStatus).toHaveBeenCalledWith('u1');
      expect(authSessionService.revokeAll).toHaveBeenCalledWith('u1', 'disabled');
      expect(audit.record).toHaveBeenCalledWith(undefined, expect.objectContaining({ action: 'account.disabled', result: 'success', userId: 'u1' }));
    });

    it('refuses to disable a super administrator', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', isActive: true, isSuper: true, roles: [] });

      const error = await service.update('u1', { roleIds: [], isActive: false }).catch(e => e);

      expect(error.getStatus()).toBe(403);
      expect(usersRepository.save).not.toHaveBeenCalled();
      expect(authSessionService.revokeAll).not.toHaveBeenCalled();
    });

    it('leaves sessions alone while the account stays enabled', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', isActive: true, isSuper: false, roles: [] });

      await service.update('u1', { roleIds: [], username: 'bob' });
      await service.update('u1', { roleIds: [], isActive: true });

      expect(usersRepository.save.mock.calls[1][0]).toMatchObject({ isActive: true });
      expect(authSessionService.invalidateAccountStatus).toHaveBeenCalledTimes(2);
      expect(authSessionService.revokeAll).not.toHaveBeenCalled();
    });

    it('re-enables a disabled account without touching sessions', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1', isActive: false, isSuper: false, roles: [] });

      const user = await service.update('u1', { roleIds: [], isActive: true });

      expect(user.isActive).toBe(true);
      expect(authSessionService.revokeAll).not.toHaveBeenCalled();
    });
  });

  describe('paginate', () => {
    it('filters by a partial username match', async () => {
      usersRepository.findAndCount.mockResolvedValue([[{ id: 'u1' }], 1]);

      await expect(service.paginate({ pageNo: 2, pageSize: 10 }, { username: 'ali' })).resolves.toEqual({
        list: [{ id: 'u1' }],
        count: 1
      });

      const args = usersRepository.findAndCount.mock.calls[0][0];
      expect(args.where.username).toBeInstanceOf(FindOperator);
      expect(args.where.username).toMatchObject({ _type: 'like', _value: '%ali%' });
      expect(args.skip).toBe(10);
      expect(args.take).toBe(10);
      expect(args.order).toEqual({ createDate: 'DESC' });
      expect(args.relations).toEqual({ roles: true, dept: true, systems: true });
    });

    it('does not filter by username when the filter is empty', async () => {
      usersRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.paginate({ pageNo: 1, pageSize: 20 }, { username: '' });

      const args = usersRepository.findAndCount.mock.calls[0][0];
      expect(args.where).toEqual({ username: undefined });
      expect(args.skip).toBe(0);
      expect(args.take).toBe(20);
    });
  });

  describe('getAndCreateByMobile', () => {
    it('returns the existing user for the mobile', async () => {
      usersRepository.findOneBy.mockResolvedValue({ id: 'u1', mobile: '13800000000' });

      await expect(service.getAndCreateByMobile('13800000000')).resolves.toEqual({
        id: 'u1',
        mobile: '13800000000'
      });
      expect(usersRepository.save).not.toHaveBeenCalled();
    });

    it('creates a user with a default nickname when the mobile is unknown', async () => {
      usersRepository.findOneBy.mockResolvedValue(null);

      const user = await service.getAndCreateByMobile('13800000000');

      expect(usersRepository.findOneBy).toHaveBeenCalledWith({ mobile: '13800000000' });
      expect(user).toBeInstanceOf(User);
      expect(user).toMatchObject({ mobile: '13800000000', nickName: '手机用户' });
      expect(usersRepository.save).toHaveBeenCalledWith(user);
    });
  });

  describe('rehashPassword', () => {
    it('replaces the stored hash', async () => {
      await service.rehashPassword('u1', 'p1', 'plain');

      expect(passwordRepository.update).toHaveBeenCalledWith('p1', { password: 'hashed(plain)' });
    });
  });

  describe('binding', () => {
    it('binds the mobile when the sms code is valid', async () => {
      usersRepository.findOneBy.mockResolvedValue({ id: 'u1', mobile: null });
      smsService.checkValidCode.mockResolvedValue(true);

      await expect(service.bindMobile('u1', '13800000000', '123456')).resolves.toMatchObject({
        mobile: '13800000000'
      });
      expect(smsService.checkValidCode).toHaveBeenCalledWith('13800000000', SmsTypeEnum.BindMobile, '123456');
    });

    it('does not change the mobile when the sms code is invalid', async () => {
      usersRepository.findOneBy.mockResolvedValue({ id: 'u1', mobile: '13900000000' });
      smsService.checkValidCode.mockResolvedValue(false);

      await expect(service.bindMobile('u1', '13800000000', '000000')).resolves.toMatchObject({
        mobile: '13900000000'
      });
    });

    it('binds the mobile returned by the mini program phone number api', async () => {
      usersRepository.findOneBy.mockResolvedValue({ id: 'u1', mobile: null });
      weixinMiniProgramService.getPhoneNumber.mockResolvedValue({ phoneNumber: '13800000000' });

      await expect(service.bindMpMobile('u1', 'wx1', 'code')).resolves.toMatchObject({
        mobile: '13800000000'
      });
      expect(weixinMiniProgramService.getPhoneNumber).toHaveBeenCalledWith('wx1', 'code');
    });

    it('stores a new argon2 hash when a username is bound', async () => {
      usersRepository.findOneBy.mockResolvedValue({ id: 'u1', username: null, password: null });
      usersRepository.save.mockImplementation(async (entity: User) => ({ ...entity, id: 'u1' }));

      const user = await service.bindUsername('u1', 'alice', 'secret');

      expect(hashPassword).toHaveBeenCalledWith('secret');
      expect(passwordRepository.save).toHaveBeenCalledWith(expect.objectContaining({ password: 'hashed(secret)' }));
      expect(user.username).toBe('alice');
    });

    it('binds the weixin identity to the current user', async () => {
      usersRepository.findOneBy.mockResolvedValue({ id: 'u1' });
      weixinPlatformUserService.getByAppidAndCode.mockResolvedValue({ id: 'w1' });

      await service.bindWeixin('u1', 'wx1', 'code');

      expect(weixinPlatformUserService.bindUser).toHaveBeenCalledWith({ id: 'w1' }, { id: 'u1' });
    });
  });

  describe('getUserWithAppidAndCodeOfWeixin', () => {
    it('creates and binds a new user when the weixin identity has none', async () => {
      const newUser = { id: 'new' };
      usersRepository.save.mockResolvedValue(newUser);
      weixinPlatformUserService.getByAppidAndCode.mockResolvedValue({ id: 'w1', user: null });

      await expect(service.getUserWithAppidAndCodeOfWeixin('wx1', 'code')).resolves.toBe(newUser);
      expect(usersRepository.save).toHaveBeenCalledWith(expect.any(User));
      expect(weixinPlatformUserService.bindUser).toHaveBeenCalledWith({ id: 'w1', user: null }, newUser);
    });

    it('returns the already bound user without creating one', async () => {
      weixinPlatformUserService.getByAppidAndCode.mockResolvedValue({ id: 'w1', user: { id: 'u1' } });

      await expect(service.getUserWithAppidAndCodeOfWeixin('wx1', 'code')).resolves.toEqual({ id: 'u1' });
      expect(usersRepository.save).not.toHaveBeenCalled();
      expect(weixinPlatformUserService.bindUser).not.toHaveBeenCalled();
    });
  });

});

describe('UsersService data range', () => {
  const scopedRequest = (scope: Partial<EffectiveScope>, deptId: string | null): AuthenticatedRequest =>
    ({
      user: { id: 'admin1', sessionId: 's1', authMode: 'bearer', mustChangePassword: false },
      authz: { scope: { all: false, selfOnly: false, ownDept: false, ownDeptAndBelow: false, deptIds: ['d5'], ...scope }, roleIds: ['r1'], deptId }
    }) as unknown as AuthenticatedRequest;
  const scoped = (constraint: ScopeConstraint): AuthenticatedRequest =>
    ({
      user: { id: 'admin1', sessionId: 's1', authMode: 'bearer', mustChangePassword: false },
      authz: {
        scope: { all: constraint.all, selfOnly: false, ownDept: false, ownDeptAndBelow: false, deptIds: constraint.deptIds ?? [] },
        roleIds: [],
        deptId: null
      }
    }) as unknown as AuthenticatedRequest;

  let usersRepository: { find: Mock; findOne: Mock; findAndCount: Mock; save: Mock };
  let rolesService: { findByIds: Mock };
  let departments: { descendantsOf: Mock };
  let systems: { setGrants: Mock; grantDefaults: Mock; grantsOf: Mock };
  let service: UsersService;
  let managerRepos: Record<string, Record<string, Mock>>;

  const entityTable = new Map<any, string>([
    [User, 'user'],
    [Password, 'password'],
    [Address, 'address'],
    [WeixinPlatformUser, 'weixinPlatformUser']
  ]);

  const inValues = (where: unknown): unknown => (where as { _value: unknown })._value;

  beforeEach(() => {
    usersRepository = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      findAndCount: vi.fn().mockResolvedValue([[], 0]),
      save: vi.fn(arg => arg)
    };
    rolesService = { findByIds: vi.fn().mockResolvedValue([]) };
    departments = { descendantsOf: vi.fn().mockResolvedValue([{ id: 'd11' }]) };
    systems = { setGrants: vi.fn(async () => []), grantDefaults: vi.fn(async () => []), grantsOf: vi.fn(async () => []) };
    managerRepos = { user: { findOne: vi.fn(), delete: vi.fn() }, password: { delete: vi.fn() }, address: { delete: vi.fn() }, weixinPlatformUser: { delete: vi.fn() } };
    const manager = { getRepository: vi.fn((entity: any) => managerRepos[entityTable.get(entity) || entity]) };
    service = new UsersService(
      usersRepository as any,
      { revokeAll: vi.fn(), invalidateAccountStatus: vi.fn() } as any,
      { validate: vi.fn(), assertNotReused: vi.fn(), record: vi.fn(), forget: vi.fn() } as any,
      { record: vi.fn(async () => undefined) } as any,
      { invalidateUser: vi.fn() } as any,
      { assertAssignable: vi.fn() } as any,
      { recordFailure: vi.fn() } as any,
      { save: vi.fn(arg => arg), delete: vi.fn(), update: vi.fn() } as any,
      rolesService as any,
      {} as any,
      {} as any,
      {} as any,
      { transaction: vi.fn(async (cb: (mgr: any) => Promise<any>) => cb(manager)) } as any,
      new DataScopeService(departments as any),
      systems as any
    );
  });

  it('lists every account for an unrestricted range and only the own department otherwise', async () => {
    await service.findAll();
    expect(usersRepository.find).toHaveBeenCalledWith({ relations: { roles: true, dept: true, systems: true } });

    await service.findAll(scopedRequest({ ownDept: true, ownDeptAndBelow: true }, 'd1'));

    const where = usersRepository.find.mock.calls[1][0].where as Record<string, unknown>[];
    expect(where[0]).toEqual({ id: 'admin1' });
    expect([...(inValues(where[1].deptId) as string[])].sort()).toEqual(['d1', 'd11', 'd5']);
  });

  it('pages only the accounts inside the range', async () => {
    await service.paginate({ pageNo: 1, pageSize: 5 }, { username: 'ali' }, scopedRequest({ selfOnly: true }, null));

    const where = (usersRepository.findAndCount.mock.calls[0][0].where as Record<string, unknown>[])[0];
    expect(where.id).toBe('admin1');
    expect(inValues(where.username)).toBe('%ali%');
  });

  it('refuses to read, change, delete or reset an account outside the range', async () => {
    usersRepository.findOne.mockResolvedValue({ id: 'u2', deptId: 'd9', roles: [], password: { id: 'p1' } });
    const outside = scoped({ all: false, userId: 'admin1', deptIds: ['d1'] });

    for (const call of [
      () => service.findScoped('u2', outside),
      () => service.update('u2', { roleIds: [] }, outside),
      () => service.resetPassword('u2', 'Str0ng!new', outside)
    ]) {
      const error = await call().catch(e => e);
      expect(error.getStatus()).toBe(403);
      expect(error.getResponse()).toEqual({ message: '目标不在你的数据范围内', code: 11024 });
    }
    expect(usersRepository.save).not.toHaveBeenCalled();

    managerRepos.user.findOne.mockResolvedValue({ id: 'u2', deptId: 'd9', addresses: [], weixinPlatformUsers: [], password: null });
    const removed = await service.remove('u2', outside).catch(e => e);
    expect(removed.getStatus()).toBe(403);
    expect(managerRepos.user.delete).not.toHaveBeenCalled();
  });

  it('lets an account inside the range through', async () => {
    usersRepository.findOne.mockResolvedValue({ id: 'u2', deptId: 'd1', roles: [], isActive: true });
    const inside = scoped({ all: false, userId: 'admin1', deptIds: ['d1'] });

    await expect(service.findScoped('u2', inside)).resolves.toMatchObject({ id: 'u2' });
    await expect(service.update('u2', { roleIds: [], username: 'bob', nickName: 'b' }, inside)).resolves.toMatchObject({ id: 'u2' });
  });
});
