import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Resource } from 'src/resources/resource.entity';
import { IamGrantRule } from './iam-grant-rule.entity';
import type { Conditions } from './abac/conditions';
import type { DataScope } from './abac/scope';

export interface GrantRuleInput {
  resourceKey: string;
  conditions?: Conditions;
  scope?: DataScope;
}

@Injectable()
export class GrantRuleService {
  constructor(
    @InjectRepository(IamGrantRule)
    private readonly repository: Repository<IamGrantRule>,
    @InjectRepository(Resource)
    private readonly resources: Repository<Resource>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  findByRoleIds(roleIds: string[]): Promise<IamGrantRule[]> {
    if (roleIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.repository.find({ where: { roleId: In(roleIds) } });
  }

  async resolve(
    rules: GrantRuleInput[],
    grantedResources: Iterable<Pick<Resource, 'id' | 'key'>>,
  ): Promise<IamGrantRule[]> {
    const held = new Map<string, string>();
    for (const resource of grantedResources) {
      held.set(resource.key, resource.id);
    }
    const seen = new Set<string>();
    for (const rule of rules) {
      if (seen.has(rule.resourceKey)) {
        throw new BadRequestException({
          message: `权限 ${rule.resourceKey} 的规则重复`,
        });
      }
      seen.add(rule.resourceKey);
      if (!held.has(rule.resourceKey)) {
        const known = await this.resources.findOne({
          where: { key: rule.resourceKey },
          select: { id: true },
        });
        throw new BadRequestException(
          known
            ? {
                message: `权限 ${rule.resourceKey} 不在该角色的权限列表中，不能为它单独设置规则`,
              }
            : { message: `权限 ${rule.resourceKey} 不存在` },
        );
      }
    }
    return rules.map((rule) =>
      this.repository.create({
        resourceId: held.get(rule.resourceKey)!,
        conditions: rule.conditions ?? null,
        scope: rule.scope ?? null,
      }),
    );
  }

  async replaceForRole(roleId: string, rules: IamGrantRule[]): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(IamGrantRule).delete({ roleId });
      if (rules.length > 0) {
        await manager
          .getRepository(IamGrantRule)
          .insert(
            rules.map((rule) => ({
              roleId,
              resourceId: rule.resourceId,
              conditions: rule.conditions ?? null,
              scope: rule.scope ?? null,
            })),
          );
      }
    });
  }

  async pruneForRole(
    roleId: string,
    keptResourceIds: Iterable<string>,
  ): Promise<void> {
    const kept = [...keptResourceIds];
    const rows = await this.repository.find({
      where: { roleId },
      select: { id: true, resourceId: true },
    });
    const stale = rows
      .filter((row) => !kept.includes(row.resourceId))
      .map((row) => row.id);
    if (stale.length > 0) {
      await this.repository.delete(stale);
    }
  }
}
