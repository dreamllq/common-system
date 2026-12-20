import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from 'src/users/user.entity';
import { GrantRuleService } from '../grant-rule.service';
import { resolveRoles, type ResolvedPermissions } from './decide';

export const NO_GRANTS: ResolvedPermissions = {
  super: false,
  roles: [],
  deptId: null,
};

@Injectable()
export class GrantLoaderService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly rules: GrantRuleService,
  ) {}

  async load(userId: string): Promise<ResolvedPermissions> {
    const user = await this.users.findOne({
      where: { id: userId },
      relations: { roles: { resources: true, system: true } },
    });
    if (!user) {
      return NO_GRANTS;
    }
    const deptId = user.deptId ?? null;
    if (user.isSuper === true) {
      return { super: true, roles: [], deptId };
    }
    const rules =
      user.roles.length > 0
        ? await this.rules.findByRoleIds(user.roles.map((role) => role.id))
        : [];
    return { super: false, roles: resolveRoles(user.roles, rules), deptId };
  }
}
