import { FindOperator } from 'typeorm';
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

jest.mock('src/common/password-hash', () => ({
  hashPassword: jest.fn(async (plain: string) => `hashed(${plain})`),
  verifyPassword: jest.fn(),
  needsRehash: jest.fn(),
  isArgon2Hash: jest.fn(),
  sha256Hex: jest.fn()
}));

import { hashPassword } from 'src/common/password-hash';

describe('UsersService', () => {
  let usersRepository: { find: jest.Mock; findOne: jest.Mock; findOneBy: jest.Mock; findAndCount: jest.Mock; save: jest.Mock; delete: jest.Mock };
  let passwordRepository: { save: jest.Mock; delete: jest.Mock; update: jest.Mock };
  let rolesService: { findByIds: jest.Mock };
  let weixinPlatformUserService: { remove: jest.Mock; getByAppidAndCode: jest.Mock; bindUser: jest.Mock };
  let smsService: { checkValidCode: jest.Mock };
  let weixinMiniProgramService: { getPhoneNumber: jest.Mock };
  let manager: Record<string, jest.Mock>;
  let service: UsersService;

  const entityTable = new Map<any, string>([
    [User, 'user'],
    [Password, 'password'],
    [Address, 'address'],
    [WeixinPlatformUser, 'weixinPlatformUser']
  ]);

  beforeEach(() => {
    usersRepository = {
      find: jest.fn(),
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      findAndCount: jest.fn(),
      save: jest.fn(arg => arg),
      delete: jest.fn()
    };
    passwordRepository = { save: jest.fn(arg => arg), delete: jest.fn(), update: jest.fn() };
    rolesService = { findByIds: jest.fn() };
    weixinPlatformUserService = { remove: jest.fn(), getByAppidAndCode: jest.fn(), bindUser: jest.fn() };
    smsService = { checkValidCode: jest.fn() };
    weixinMiniProgramService = { getPhoneNumber: jest.fn() };

    const managerRepos: Record<string, Record<string, jest.Mock>> = {
      user: { findOne: jest.fn(), delete: jest.fn() },
      password: { delete: jest.fn() },
      address: { delete: jest.fn() },
      weixinPlatformUser: { delete: jest.fn() }
    };
    manager = {
      getRepository: jest.fn((entity: any) => managerRepos[entityTable.get(entity) || entity])
    };
    const dataSource = {
      transaction: jest.fn(async (cb: (mgr: any) => Promise<any>) => cb(manager))
    };

    service = new UsersService(
      usersRepository as any,
      passwordRepository as any,
      rolesService as any,
      weixinPlatformUserService as any,
      smsService as any,
      weixinMiniProgramService as any,
      dataSource as any
    );
    (hashPassword as jest.Mock).mockClear();
    (hashPassword as jest.Mock).mockImplementation(async (plain: string) => `hashed(${plain})`);
  });

  describe('findOne', () => {
    it('loads roles with their resources by default', async () => {
      usersRepository.findOne.mockResolvedValue({ id: 'u1' });

      await expect(service.findOne('u1')).resolves.toEqual({ id: 'u1' });
      expect(usersRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'u1' },
        relations: { roles: { resources: true } }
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
    });

    it('rejects an unknown user', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      const error = await service.update('missing', {}).catch(e => e);

      expect(error.getStatus()).toBe(400);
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
      expect(args.relations).toEqual({ roles: true });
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
