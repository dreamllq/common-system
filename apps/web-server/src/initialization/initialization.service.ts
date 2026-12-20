import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { User } from 'src/users/user.entity';
import { Password } from 'src/users/password.entity';
import { hashPassword } from 'src/common/password-hash';
import { PasswordPolicyService } from 'src/iam/password/password-policy.service';

export type CreateSuperAdminOptions = {
  username: string;
  password: string;
};

@Injectable()
export class InitializationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly passwordPolicyService: PasswordPolicyService
  ) {}

  async createSuperAdmin(user: CreateSuperAdminOptions): Promise<void> {
    this.passwordPolicyService.validate(user.password, { username: user.username });
    await this.dataSource.transaction(async (manager) => {
      const existing = await manager.getRepository(User).findOne({
        where: { isSuper: true },
        lock: { mode: 'pessimistic_write' }
      });
      if (existing) {
        throw new HttpException({
          message: '超级管理员已存在，无法再次添加',
          code: 10001
        }, HttpStatus.BAD_REQUEST);
      }

      const password = new Password();
      password.password = await hashPassword(user.password);
      await manager.getRepository(Password).save(password);

      const superAdmin = new User();
      superAdmin.username = user.username;
      superAdmin.nickName = '超级管理员';
      superAdmin.password = password;
      superAdmin.isSuper = true;
      superAdmin.kind = 'staff';
      await manager.getRepository(User).save(superAdmin);
    });
  }
}
