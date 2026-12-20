export type DeptScopeType =
  'all' | 'custom' | 'dept' | 'dept_and_below' | 'self';

export interface DataScope {
  dept: DeptScopeType;
  deptIds?: string[];
}

export interface EffectiveScope {
  all: boolean;
  selfOnly: boolean;
  ownDept: boolean;
  ownDeptAndBelow: boolean;
  deptIds: string[];
}

export const DEPT_SCOPE_TYPES: DeptScopeType[] = [
  'all',
  'custom',
  'dept',
  'dept_and_below',
  'self',
];

export const DEPT_SCOPE_LABELS: Record<DeptScopeType, string> = {
  all: '全部数据',
  custom: '自定义部门',
  dept: '本部门数据',
  dept_and_below: '本部门及以下数据',
  self: '仅本人数据',
};

export const ALL_DATA: DataScope = { dept: 'all' };

export function normalizeScope(scope: DataScope | null | undefined): DataScope {
  if (!scope || !DEPT_SCOPE_TYPES.includes(scope.dept)) {
    return ALL_DATA;
  }
  if (scope.dept !== 'custom') {
    return { dept: scope.dept };
  }
  const deptIds = [
    ...new Set(
      (scope.deptIds ?? []).filter(
        (id) => typeof id === 'string' && id.length > 0,
      ),
    ),
  ];
  return deptIds.length > 0 ? { dept: 'custom', deptIds } : ALL_DATA;
}

export const EVERYTHING: EffectiveScope = {
  all: true,
  selfOnly: false,
  ownDept: true,
  ownDeptAndBelow: true,
  deptIds: [],
};

export function mergeScopes(scopes: DataScope[]): EffectiveScope {
  if (scopes.some((scope) => scope.dept === 'all')) {
    return EVERYTHING;
  }
  const deptIds = new Set<string>();
  let ownDept = false;
  let ownDeptAndBelow = false;
  for (const scope of scopes) {
    if (scope.dept === 'custom') {
      scope.deptIds?.forEach((id) => deptIds.add(id));
    } else if (scope.dept === 'dept') {
      ownDept = true;
    } else if (scope.dept === 'dept_and_below') {
      ownDept = true;
      ownDeptAndBelow = true;
    }
  }
  const bounded = ownDept || deptIds.size > 0;
  return {
    all: false,
    selfOnly: !bounded,
    ownDept,
    ownDeptAndBelow,
    deptIds: [...deptIds].sort(),
  };
}

export const describeScope = (scope: DataScope): string =>
  scope.dept === 'custom'
    ? `${DEPT_SCOPE_LABELS.custom}（${scope.deptIds?.length ?? 0} 个部门）`
    : DEPT_SCOPE_LABELS[scope.dept];
