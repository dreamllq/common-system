import { SYSTEM_CONSOLE, SystemService } from 'src/iam/authz/system/system.service';
import type { IamSystem } from 'src/iam/authz/system/iam-system.entity';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IPaginationOptions, IPaginationResult } from 'src/types';
import { DeleteResult, In, Like, Repository } from 'typeorm';
import { Role } from './role.entity';
import { ResourcesService } from 'src/resources/resources.service';
import { User } from 'src/users/user.entity';
import { PermissionCacheService } from 'src/iam/authz/permission-cache.service';
import { GrantRuleService } from 'src/iam/authz/grant-rule.service';
import { DepartmentService } from 'src/department/department.service';
import type { DataScope } from 'src/iam/authz/abac/scope';
import type { DataScopeDto } from './dtos/scope.dto';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private rolesRepository: Repository<Role>,
    private readonly resourcesService: ResourcesService,
    private readonly permissionCache: PermissionCacheService,
    private readonly grantRules: GrantRuleService,
    private readonly departmentsService: DepartmentService,
    private readonly systems: SystemService,
  ) {}

  findAll(): Promise<Role[]> {
    return this.rolesRepository.find({
      relations: { resources: true, rules: { resource: true }, system: true },
    });
  }

  findOne(id: string): Promise<Role> {
    return this.rolesRepository.findOne({
      where: { id },
      relations: { resources: true, rules: { resource: true }, system: true },
    });
  }

  async create(role, userId) {
    const resources = await this.resourcesService.findByIds(role.resourceIds);
    const scope = await this.scopeOf(role.scope);
    const rules = role.rules
      ? await this.grantRules.resolve(role.rules, resources)
      : [];
    const user = new User();
    user.id = userId;

    const roleEntity = new Role();
    roleEntity.name = role.name;
    roleEntity.desc = role.desc;
    roleEntity.creator = user;
    roleEntity.resources = resources;
    roleEntity.conditions = role.conditions ?? null;
    roleEntity.scope = scope;
    roleEntity.system = await this.systemOf(
      role.system === undefined ? SYSTEM_CONSOLE : role.system,
    );

    const saved = await this.rolesRepository.save(roleEntity);
    if (role.rules) {
      await this.grantRules.replaceForRole(saved.id, rules);
    }
    saved.rules = rules;
    await this.permissionCache.invalidateAll();
    return saved;
  }

  async remove(id: string): Promise<DeleteResult> {
    const result = await this.rolesRepository.delete(id);
    await this.permissionCache.invalidateAll();
    return result;
  }

  async update(id: string, roleOption) {
    const role = await this.rolesRepository.findOne({
      where: { id },
      relations: { resources: true },
    });
    if (!role) {
      throw new BadRequestException({ message: '角色不存在' });
    }
    const resources = await this.resourcesService.findByIds(
      roleOption.resourceIds,
    );
    const rules = roleOption.rules
      ? await this.grantRules.resolve(roleOption.rules, resources)
      : null;
    const scope = await this.scopeOf(roleOption.scope);

    role.desc = roleOption.desc;
    if (roleOption.system !== undefined) {
      role.system = await this.systemOf(roleOption.system);
    }
    role.resources = resources;
    if (roleOption.conditions !== undefined) {
      role.conditions = roleOption.conditions;
    }
    if (roleOption.scope !== undefined) {
      role.scope = scope;
    }
    const saved = await this.rolesRepository.save(role);
    if (rules) {
      await this.grantRules.replaceForRole(saved.id, rules);
    } else {
      await this.grantRules.pruneForRole(
        saved.id,
        resources.map((resource) => resource.id),
      );
    }
    await this.permissionCache.invalidateAll();
    return this.findOne(saved.id);
  }

  async paginate(
    options: IPaginationOptions,
    filter: { name: string },
  ): Promise<IPaginationResult<Role>> {
    const list = await this.rolesRepository.find({
      where: { name: Like(`%${filter.name}%`) },
      order: { createDate: 'DESC' },
      skip: (options.pageNo - 1) * options.pageSize,
      take: options.pageSize,
      relations: { resources: true },
    });

    const count = await this.rolesRepository.count({
      where: { name: Like(`%${filter.name}%`) },
    });

    return {
      list,
      count,
    };
  }

  findByIds(ids) {
    return this.rolesRepository.find({ where: { id: In(ids || []) } });
  }

  private async systemOf(code: string | null): Promise<IamSystem | null> {
    return code ? (await this.systems.assertUsable([code]))[0] : null;
  }

  private async scopeOf(
    scope: DataScopeDto | null | undefined,
  ): Promise<DataScope | null> {
    if (!scope) {
      return null;
    }
    if (scope.dept !== 'custom') {
      return { dept: scope.dept };
    }
    const deptIds = [...new Set(scope.deptIds ?? [])];
    if (deptIds.length === 0) {
      throw new BadRequestException({
        message: '自定义数据范围至少选择一个部门',
      });
    }
    await this.departmentsService.assertExist(deptIds);
    return { dept: 'custom', deptIds };
  }
}
