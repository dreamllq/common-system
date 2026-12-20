import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AUTH_POLICY, type AuthPolicy } from '../../auth-policy';
import { clientAddress } from '../../audit/security-audit.service';
import {
  type ConditionContext,
  type ConditionFailure,
  type Conditions,
  mergeConditions,
} from './conditions';
import {
  decide,
  type Decision,
  type GrantView,
  type ResolvedPermissions,
} from './decide';
import { EVERYTHING, type DataScope, type EffectiveScope } from './scope';
import { GrantLoaderService } from './grant-loader.service';
import type { AuthenticatedRequest } from '../../guards/request-guards';

export interface ExplanationRole {
  roleId: string;
  roleName: string;
  granted: boolean;
  conditions: Conditions | null;
  scope: DataScope;
  allowed: boolean;
  failures: ConditionFailure[];
}

export interface Explanation {
  userId: string;
  permission: string;
  allowed: boolean;
  super: boolean;
  evaluatedAt: string;
  context: { ip: string | null; system: string; timeZone: string };
  scope: EffectiveScope;
  roles: ExplanationRole[];
}

const DEFAULT_SYSTEM = 'console';

export const explainConditions = (
  role: ResolvedPermissions['roles'][number],
  permission: string,
  context: ConditionContext,
): {
  conditions: Conditions | null;
  scope: DataScope;
  allowed: boolean;
  failures: ConditionFailure[];
} => {
  const conditions = mergeConditions(
    role.conditions,
    role.rules[permission]?.conditions,
  );
  const decision: Decision = decide(
    { super: false, roles: [role] },
    [permission],
    context,
  );
  const view: GrantView | undefined =
    decision.matched[0] ?? decision.blocked[0];
  return {
    conditions,
    scope: role.rules[permission]?.scope ?? role.scope,
    allowed: view?.allowed ?? false,
    failures: view?.failures ?? [],
  };
};

@Injectable()
export class AuthzExplainService {
  constructor(
    private readonly loader: GrantLoaderService,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
  ) {}

  context(request?: Request): ConditionContext {
    return {
      now: new Date(),
      ip: clientAddress(request),
      system: (request as AuthenticatedRequest | undefined)?.user?.system || DEFAULT_SYSTEM,
      timeZone: this.policy.timeZone,
    };
  }

  async explain(
    userId: string,
    permission: string,
    context: ConditionContext,
  ): Promise<Explanation> {
    const resolved = await this.loader.load(userId);
    const roles = resolved.roles.map((role) => {
      const granted = role.permissions.includes(permission);
      const evaluated = explainConditions(role, permission, context);
      return {
        roleId: role.id,
        roleName: role.name,
        granted,
        allowed: granted && evaluated.allowed,
        conditions: granted ? evaluated.conditions : null,
        scope: evaluated.scope,
        failures: granted ? evaluated.failures : [],
      };
    });
    const decision = resolved.super
      ? null
      : decide(resolved, [permission], context);
    return {
      userId,
      permission,
      allowed: resolved.super || decision!.allowed,
      super: resolved.super,
      evaluatedAt: context.now.toISOString(),
      context: {
        ip: context.ip,
        system: context.system,
        timeZone: context.timeZone,
      },
      scope: resolved.super ? EVERYTHING : decision!.scope,
      roles,
    };
  }

  async holdsPermission(
    userId: string,
    permission: string,
    context: ConditionContext,
  ): Promise<boolean> {
    const resolved = await this.loader.load(userId);
    return resolved.super || decide(resolved, [permission], context).allowed;
  }
}
