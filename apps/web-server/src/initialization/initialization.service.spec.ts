import { HttpStatus } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { InitializationService } from './initialization.service';
import { Password } from 'src/users/password.entity';
import { User } from 'src/users/user.entity';

vi.mock('src/common/password-hash', () => ({ hashPassword: vi.fn(async (plain: string) => `hashed(${plain})`) }));

describe('InitializationService', () => {
  let manager: { getRepository: Mock };
  let dataSource: { transaction: Mock };
  let passwordPolicyService: { validate: Mock };
  let service: InitializationService;
  let existingSuperAdmin: unknown;

  beforeEach(() => {
    existingSuperAdmin = null;
    const repositories = {
      [User.name]: {
        findOne: vi.fn(async () => existingSuperAdmin),
        save: vi.fn(async (user: any) => user)
      },
      [Password.name]: { save: vi.fn(async (password: any) => password) }
    };
    manager = { getRepository: vi.fn((entity: any) => repositories[entity.name]) };
    dataSource = { transaction: vi.fn(async (cb: (mgr: any) => Promise<any>) => cb(manager)) };
    passwordPolicyService = { validate: vi.fn() };
    service = new InitializationService(dataSource as any, passwordPolicyService as any);
  });

  it('creates the first super administrator with a policy checked password', async () => {
    await service.createSuperAdmin({ username: 'admin', password: 'Str0ng!pass' });

    expect(passwordPolicyService.validate).toHaveBeenCalledWith('Str0ng!pass', { username: 'admin' });
    expect(manager.getRepository(User).findOne).toHaveBeenCalledWith({ where: { isSuper: true }, lock: { mode: 'pessimistic_write' } });
    expect(manager.getRepository(Password).save).toHaveBeenCalledWith({ password: 'hashed(Str0ng!pass)' });
    expect(manager.getRepository(User).save).toHaveBeenCalledWith(expect.objectContaining({ username: 'admin', nickName: '超级管理员', isSuper: true }));
  });

  it('refuses a weak password before touching the database', async () => {
    passwordPolicyService.validate.mockImplementation(() => {
      throw new Error('too weak');
    });

    await expect(service.createSuperAdmin({ username: 'admin', password: 'weak' })).rejects.toThrow('too weak');

    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('refuses to create a second super administrator', async () => {
    existingSuperAdmin = { id: 'u1' };

    const error = await service.createSuperAdmin({ username: 'admin', password: 'Str0ng!pass' }).catch(e => e);

    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(error.getResponse()).toEqual({ message: '超级管理员已存在，无法再次添加', code: 10001 });
    expect(manager.getRepository(User).save).not.toHaveBeenCalled();
  });
});
