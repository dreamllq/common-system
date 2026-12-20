import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Request } from 'express';
import { IPaginationOptions, IPaginationResult } from 'src/types';
import { FindOptionsRelations, Like, Repository } from 'typeorm';
import { Password } from './password.entity';
import { User } from './user.entity';
import { RolesService } from 'src/roles/roles.service';
import { SmsService } from 'src/sms/sms.service';
import { SmsTypeEnum } from 'src/sms/types';
import { WeixinMiniProgramService } from 'src/weixin-platform/weixin-mini-program/weixin-mini-program.service';
import { WeixinPlatformUserService } from 'src/weixin-platform/weixin-platform-user/weixin-platform-user.service';
import { WeixinPlatformUser } from 'src/weixin-platform/weixin-platform-user/weixin-platform-user.entity';
import { Address } from 'src/address/address.entity';
import { hashPassword, verifyPassword } from 'src/common/password-hash';
import { DepartmentService } from 'src/department/department.service';
import type { AccountKind } from 'src/iam/auth-policy';
import { loginAttemptFrom, LoginProtectionService } from 'src/iam/login-protection/login-protection.service';
import { PASSWORD_ERROR_CODES, PasswordPolicyService } from 'src/iam/password/password-policy.service';
import { DataScopeService, type ScopeConstraint } from 'src/iam/authz/data-scope.service';
import { AuthSessionService } from 'src/iam/session/auth-session.service';
import { AuditActions, SecurityAuditService } from 'src/iam/audit/security-audit.service';
import { PermissionCacheService } from 'src/iam/authz/permission-cache.service';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';
import { defaultSystemCodes, SystemService } from 'src/iam/authz/system/system.service';

const operatorOf = (request?: Request): string | null => (request?.user as AuthenticatedRequest['user'] | undefined)?.id ?? null;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    private readonly authSessionService: AuthSessionService,
    private readonly passwordPolicyService: PasswordPolicyService,
    private readonly audit: SecurityAuditService,
    private readonly permissionCache: PermissionCacheService,
    private readonly departmentsService: DepartmentService,
    private readonly loginProtection: LoginProtectionService,
    @InjectRepository(Password)
    private passwordRepository: Repository<Password>,
    private readonly rolesService: RolesService,
    private readonly weixinPlatformUserService: WeixinPlatformUserService,
    private readonly smsService: SmsService,
    private readonly weixinMiniProgramService: WeixinMiniProgramService,
    private readonly dataSource: DataSource,
    private readonly dataScope: DataScopeService,
  private readonly systems: SystemService
  ) {}

  async findAll(request?: Request): Promise<User[]> {
    const where = this.dataScope.selfFragments(await this.dataScope.of(request as AuthenticatedRequest));
    return this.usersRepository.find({ relations: { roles: true, dept: true, systems: true }, ...(where.length > 0 ? { where } : {}) });
  }

  async findScoped(id: string, request?: Request): Promise<User> {
    const user = await this.findOne(id);
    if (!user) {
      throw new HttpException({ message: '用户不存在' }, HttpStatus.BAD_REQUEST);
    }
    this.dataScope.assertWithin(await this.dataScope.of(request as AuthenticatedRequest), user);
    return user;
  }

  findOne(id, options: {relations?: FindOptionsRelations<User>} = { relations: { roles: { resources: true }, dept: true, systems: true } }): Promise<User> {
    return this.usersRepository.findOne({
      where: { id },
      relations: options.relations
    });
  }

  isSuper(userId: string): Promise<boolean> {
    return this.usersRepository.findOneBy({ id: userId, isSuper: true }).then(user => user !== null);
  }

  private scopedWhere(filters: Record<string, unknown>, constraint: ScopeConstraint): Record<string, unknown> | Record<string, unknown>[] {
    const fragments = this.dataScope.selfFragments(constraint);
    return fragments.length === 0 ? filters : fragments.map(fragment => ({ ...filters, ...fragment }));
  }

  async rehashPassword(userId: string, passwordId: string, plain: string) {
    await this.passwordRepository.update(passwordId, { password: await hashPassword(plain) });
  }

  async remove(id, request?: Request) {
    const scope = await this.dataScope.of(request as AuthenticatedRequest);
    await this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const user = await userRepository.findOne({
        where: { id },
        relations: {
          addresses: true,
          weixinPlatformUsers: true,
          password: true
        }
      });
      if (!user) {
        throw new HttpException({ message: '用户不存在' }, HttpStatus.BAD_REQUEST);
      }
      if (user.isSuper) {
        throw new HttpException({ message: '不能删除超级管理员账号' }, HttpStatus.FORBIDDEN);
      }
      this.dataScope.assertWithin(scope, user);

      const addressIds = user.addresses.map(item => item.id);
      if (addressIds.length > 0) {
        await manager.getRepository(Address).delete(addressIds);
      }

      const weixinPlatformUserIds = user.weixinPlatformUsers.map(item => item.id);
      if (weixinPlatformUserIds.length > 0) {
        await manager.getRepository(WeixinPlatformUser).delete(weixinPlatformUserIds);
      }

      await userRepository.delete({
        id: id,
        isSuper: false
      });

      if (user.password) {
        await manager.getRepository(Password).delete(user.password.id);
      }
    });
    await this.authSessionService.revokeAll(id, 'account_removed');
    await this.authSessionService.invalidateAccountStatus(id);
    await this.passwordPolicyService.forget(id);
    await this.permissionCache.invalidateUser(id);
  }

  async create(userOption) {
    if (userOption.password) {
      this.passwordPolicyService.validate(userOption.password, { username: userOption.username, mobile: userOption.mobile });
    }
    const kind: AccountKind = userOption.kind ?? 'staff';
    if (kind === 'customer' && (userOption.roleIds?.length ?? 0) > 0) {
      throw new BadRequestException({ message: '客户账号不能分配角色' });
    }
    const deptId = userOption.deptId ? (await this.departmentsService.assertAssignable(userOption.deptId)).id : null;
    const roles = await this.rolesService.findByIds(userOption.roleIds);
    const password = new Password();
    password.password = userOption.password ? await hashPassword(userOption.password) : null;
    await this.passwordRepository.save(password);

    const user = new User();
    user.kind = kind;
    user.deptId = deptId;
    user.mustChangePassword = userOption.password ? (userOption.mustChangePassword ?? true) : false;
    user.username = userOption.username ?? null;
    user.nickName = userOption.nickName ?? null;
    user.password = password;
    user.isSuper = false;
    user.roles = roles;
    user.mobile = userOption.mobile ?? null;
    user.headimg = userOption.headimg;
    const saved = await this.usersRepository.save(user);
    delete saved.password;
    await this.passwordPolicyService.record(saved.id, password.password);
    saved.systems = await this.systems.setGrants(saved.id, userOption.systemCodes ?? defaultSystemCodes(kind));
    return saved;
  }

  async update(id, userOption, request?: AuthenticatedRequest) {
    const user = await this.usersRepository.findOne({
      where: { id },
      relations: { roles: true }
    });
    if (!user) {
      throw new HttpException({ message: '用户不存在' }, HttpStatus.BAD_REQUEST);
    }
    if (userOption.kind === 'customer' && (userOption.roleIds?.length ?? 0) > 0) {
      throw new BadRequestException({ message: '客户账号不能分配角色' });
    }
    this.dataScope.assertWithin(await this.dataScope.of(request), user);
    if (userOption.deptId !== undefined) {
      user.deptId = userOption.deptId === null ? null : (await this.departmentsService.assertAssignable(userOption.deptId)).id;
    }
    if (userOption.kind !== undefined) {
      user.kind = userOption.kind;
    }
    const roles = await this.rolesService.findByIds(userOption.roleIds);
    user.roles = roles;
    user.mobile = userOption.mobile ?? null;
    user.username = userOption.username ?? null;
    user.nickName = userOption.nickName ?? null;
    user.headimg = userOption.headimg;
    const disabling = userOption.isActive === false && user.isActive === true;
    if (disabling && user.isSuper) {
      throw new HttpException({ message: '不能停用超级管理员账号' }, HttpStatus.FORBIDDEN);
    }
    if (typeof userOption.isActive === 'boolean') {
      user.isActive = userOption.isActive;
    }
    const saved = await this.usersRepository.save(user);
    delete saved.password;
    await this.authSessionService.invalidateAccountStatus(user.id);
    await this.permissionCache.invalidateUser(user.id);
    if (userOption.systemCodes !== undefined) {
      saved.systems = await this.systems.setGrants(user.id, userOption.systemCodes);
    }
    if (disabling) {
      await this.authSessionService.revokeAll(user.id, 'disabled');
      await this.audit.record(request, {
        action: AuditActions.accountDisabled,
        result: 'success',
        userId: user.id,
        details: { operator: request?.user?.id ?? null }
      });
    }
    return saved;
  }

  async resetPassword(id: string, newPassword: string, request?: Request): Promise<void> {
    const user = await this.usersRepository.findOne({ where: { id }, relations: { password: true } });
    if (!user) {
      throw new HttpException({ message: '用户不存在' }, HttpStatus.BAD_REQUEST);
    }
    if (user.isSuper) {
      throw new ForbiddenException({ message: '不能重置超级管理员的密码' });
    }
    this.dataScope.assertWithin(await this.dataScope.of(request as AuthenticatedRequest), user);
    await this.replacePassword(user, newPassword, true);
    await this.authSessionService.revokeAll(id, 'password_reset', request);
    await this.audit.record(request, {
      action: AuditActions.passwordReset,
      result: 'success',
      userId: id,
      details: { operator: operatorOf(request) }
    });
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string, request?: Request): Promise<void> {
    const user = await this.usersRepository.findOne({ where: { id: userId }, relations: { password: true } });
    if (!user?.password?.password) {
      throw new BadRequestException({ message: '当前账号未设置密码，请先绑定用户名和密码' });
    }
    if (!(await verifyPassword(user.password.password, oldPassword))) {
      await this.loginProtection.recordFailure(loginAttemptFrom(request, user.username), 'wrong current password', request);
      await this.audit.record(request, { action: AuditActions.passwordChanged, result: 'failure', userId, reason: 'wrong password' });
      throw new BadRequestException({ message: '原密码错误', code: PASSWORD_ERROR_CODES.wrongCurrent });
    }
    const forced = user.mustChangePassword === true;
    await this.replacePassword(user, newPassword, false);
    await this.audit.record(request, { action: AuditActions.passwordChanged, result: 'success', userId, details: { forced } });
  }

  private async replacePassword(user: User, plain: string, mustChangePassword: boolean): Promise<void> {
    this.passwordPolicyService.validate(plain, { username: user.username, mobile: user.mobile });
    await this.passwordPolicyService.assertNotReused(user.id, plain);
    const password = new Password();
    password.password = await hashPassword(plain);
    const previousPasswordId = user.password?.id ?? null;
    await this.dataSource.transaction(async (manager) => {
      const saved = await manager.getRepository(Password).save(password);
      await manager.getRepository(User).update({ id: user.id }, { password: saved, mustChangePassword });
      if (previousPasswordId) {
        await manager.getRepository(Password).delete(previousPasswordId);
      }
    });
    await this.passwordPolicyService.record(user.id, password.password);
  }

  findUserByName(username: string, relations?:FindOptionsRelations<User>): Promise<User | undefined> {
    return this.usersRepository.findOne({
      where: { username },
      relations: relations
    });
  }

  findSuperAdmin(): Promise<User | undefined> {
    return this.usersRepository.findOneBy({ isSuper: true });
  }

  async paginate(options: IPaginationOptions, filter: {username?: string}, request?: Request): Promise<IPaginationResult<User>> {
    const [list, count] = await this.usersRepository.findAndCount({
      where: this.scopedWhere(
        { username: filter.username === '' ? undefined : Like(`%${ filter.username }%`) },
        await this.dataScope.of(request as AuthenticatedRequest)
      ),
      order: { createDate: 'DESC' },
      skip: (options.pageNo - 1) * options.pageSize,
      take: options.pageSize,
      relations: { roles: true, dept: true, systems: true }
    });
    return {
      list,
      count
    };
  }

  async getAndCreateByMobile(mobile) {
    const user = await this.usersRepository.findOneBy({ mobile });
    if (user !== null) {
      return user;
    } else {
      const newUser = new User();
      newUser.mobile = mobile;
      newUser.nickName = '手机用户';
      const saved = await this.usersRepository.save(newUser);
      await this.systems.grantDefaults(saved.id, 'customer');
      return saved;
    }
  }

  async getUserWithAppidAndCodeOfWeixin(appid, code) {
    const weixinPlatformUser = await this.weixinPlatformUserService.getByAppidAndCode(appid, code);
    if (!weixinPlatformUser.user) {
      const user = await this.usersRepository.save(new User());
      await this.systems.grantDefaults(user.id, 'customer');
      await this.weixinPlatformUserService.bindUser(weixinPlatformUser, user);
      return user;
    }
    return weixinPlatformUser.user;
  }

  async bindWeixin(id, appid, code) {
    const user = await this.usersRepository.findOneBy({ id });
    const weixinPlatformUser = await this.weixinPlatformUserService.getByAppidAndCode(appid, code);
    await this.weixinPlatformUserService.bindUser(weixinPlatformUser, user);
    return;
  }

  async bindMobile(id, mobile, code) {
    const user = await this.usersRepository.findOneBy({ id });
    const pass = await this.smsService.checkValidCode(mobile, SmsTypeEnum.BindMobile, code);
    if (user && pass) {
      user.mobile = mobile;
    }

    return this.usersRepository.save(user);
  }

  async bindMpMobile(id, appid, code) {
    const user = await this.usersRepository.findOneBy({ id });
    const res = await this.weixinMiniProgramService.getPhoneNumber(appid, code);
    if (user && res && res.phoneNumber) {
      user.mobile = res.phoneNumber;
    }
    return this.usersRepository.save(user);
  }

  async bindUsername(id, username, password, request?: AuthenticatedRequest) {
    const user = await this.usersRepository.findOneBy({ id });
    if (!user) {
      throw new HttpException({ message: '用户不存在' }, HttpStatus.BAD_REQUEST);
    }
    this.passwordPolicyService.validate(password, { username, mobile: user.mobile });
    await this.passwordPolicyService.assertNotReused(id, password);
    const pw = new Password();
    pw.password = await hashPassword(password);
    await this.passwordRepository.save(pw);
    user.username = username;
    user.password = pw;
    const saved = await this.usersRepository.save(user);
    delete saved.password;
    await this.passwordPolicyService.record(id, pw.password);
    await this.audit.record(request, { action: AuditActions.passwordChanged, result: 'success', userId: id });
    return saved;
  }
}
