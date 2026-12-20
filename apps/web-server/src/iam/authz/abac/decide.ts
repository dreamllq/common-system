import {
  type ConditionContext,
  type ConditionFailure,
  type Conditions,
  evaluateConditions,
  mergeConditions,
} from './conditions';
import {
  ALL_DATA,
  type DataScope,
  type EffectiveScope,
  EVERYTHING,
  mergeScopes,
  normalizeScope,
} from './scope';

export interface ResolvedRule {
  conditions?: Conditions;
  scope?: DataScope;
}

export interface ResolvedRole {
  id: string;
  name: string;
  permissions: string[];
  conditions: Conditions | null;
  scope: DataScope;
  rules: Record<string, ResolvedRule>;
  system?: string | null;
}

export interface ResolvedPermissions {
  super: boolean;
  roles: ResolvedRole[];
  deptId?: string | null;
}

export interface GrantView {
  roleId: string;
  roleName: string;
  permission: string;
  grants: boolean;
  conditions: Conditions | null;
  scope: DataScope;
  allowed: boolean;
  failures: ConditionFailure[];
}

export interface Decision {
  allowed: boolean;
  matched: GrantView[];
  blocked: GrantView[];
  missing: string[];
  scope: EffectiveScope;
}

export const NO_SCOPE: EffectiveScope = {
  all: false,
  selfOnly: true,
  ownDept: false,
  ownDeptAndBelow: false,
  deptIds: [],
};

export const permissionKeysOf = (resolved: ResolvedPermissions): string[] =>
  [...new Set(resolved.roles.flatMap((role) => role.permissions))].sort();

export function resolveRoles(
  roles: Array<{
    id: string;
    name: string;
    conditions?: Conditions | null;
    scope?: DataScope | null;
    resources?: Array<{ id: string; key: string }>;
    system?: { code: string } | null;
  }>,
  rules: Array<{
    roleId: string;
    resourceId: string;
    conditions?: Conditions | null;
    scope?: DataScope | null;
  }>,
): ResolvedRole[] {
  const byRole = new Map<string, typeof rules>();
  for (const rule of rules) {
    const list = byRole.get(rule.roleId) ?? [];
    list.push(rule);
    byRole.set(rule.roleId, list);
  }
  return roles.map((role) => {
    const resources = role.resources ?? [];
    const keysOf = new Map(
      resources.map((resource) => [resource.id, resource.key]),
    );
    const resolvedRules: Record<string, ResolvedRule> = {};
    for (const rule of byRole.get(role.id) ?? []) {
      const key = keysOf.get(rule.resourceId);
      if (key) {
        resolvedRules[key] = {
          ...(rule.conditions ? { conditions: rule.conditions } : {}),
          ...(rule.scope ? { scope: normalizeScope(rule.scope) } : {}),
        };
      }
    }
    return {
      id: role.id,
      name: role.name,
      permissions: [...new Set(resources.map((resource) => resource.key))],
      conditions: role.conditions ?? null,
      scope: normalizeScope(role.scope ?? ALL_DATA),
      rules: resolvedRules,
      system: role.system?.code ?? null,
    };
  });
}

export function decide(
  resolved: ResolvedPermissions,
  required: string[],
  context: ConditionContext,
): Decision {
  if (required.length === 0) {
    return {
      allowed: true,
      matched: [],
      blocked: [],
      missing: [],
      scope: EVERYTHING,
    };
  }
  const matched: GrantView[] = [];
  const blocked: GrantView[] = [];
  const missing: string[] = [];
  for (const permission of required) {
    const candidates = resolved.roles.filter(
      (role) =>
        role.permissions.includes(permission) &&
        (!role.system || role.system === context.system),
    );
    if (candidates.length === 0) {
      missing.push(permission);
      continue;
    }
    let covered = false;
    for (const role of candidates) {
      const rule = role.rules[permission];
      const conditions = mergeConditions(role.conditions, rule?.conditions);
      const result = evaluateConditions(conditions, context);
      const view: GrantView = {
        roleId: role.id,
        roleName: role.name,
        permission,
        grants: true,
        conditions,
        scope: rule?.scope ?? role.scope,
        allowed: result.allowed,
        failures: result.failures,
      };
      if (result.allowed) {
        matched.push(view);
        covered = true;
      } else {
        blocked.push(view);
      }
    }
    if (!covered) {
      missing.push(permission);
    }
  }
  const allowed = missing.length === 0;
  return {
    allowed,
    matched,
    blocked,
    missing,
    scope: allowed ? mergeScopes(matched.map((view) => view.scope)) : NO_SCOPE,
  };
}
