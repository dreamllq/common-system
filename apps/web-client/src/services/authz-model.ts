export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface TimeWindow {
  days?: Weekday[];
  from: string;
  to: string;
}

export interface TimeCondition {
  windows: TimeWindow[];
  timeZone?: string;
}

export interface IpCondition {
  allow?: string[];
  deny?: string[];
}

export interface Conditions {
  time?: TimeCondition | null;
  ip?: IpCondition | null;
  systems?: string[] | null;
}

export type DeptScopeType = 'all' | 'custom' | 'dept' | 'dept_and_below' | 'self';

export interface DataScope {
  dept: DeptScopeType;
  deptIds?: string[];
}

export interface GrantRule {
  resourceKey: string;
  conditions?: Conditions;
  scope?: DataScope;
}

export const PERMISSION_CONDITIONS_CODE = 11023;

export const WEEKDAYS: { value: Weekday; label: string }[] = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' }
];

export const WORKDAYS: Weekday[] = [1, 2, 3, 4, 5];

export const DEPT_SCOPES: { value: DeptScopeType; label: string }[] = [
  { value: 'all', label: '全部数据' },
  { value: 'custom', label: '自定义部门' },
  { value: 'dept', label: '本部门数据' },
  { value: 'dept_and_below', label: '本部门及以下数据' },
  { value: 'self', label: '仅本人数据' }
];

export const DIMENSIONS = ['time', 'ip', 'systems'] as const;

export const DIMENSION_LABELS: Record<(typeof DIMENSIONS)[number], string> = {
  time: '访问时段',
  ip: '来源网络',
  systems: '来源系统'
};

export const INHERITED = '继承角色';
export const UNRESTRICTED = '不限制';

const dayLabel = (day: Weekday): string => WEEKDAYS.find(option => option.value === day)?.label ?? String(day);

export const describeTime = (condition: TimeCondition): string => {
  return condition.windows
    .map(window => {
      const days = window.days?.length ? window.days.map(dayLabel).join('') : '每天';
      return `${days} ${window.from}-${window.to}`;
    })
    .join('；');
};

export const describeIp = (condition: IpCondition): string => {
  const parts = [
    condition.allow?.length ? `仅 ${condition.allow.join('、')}` : '',
    condition.deny?.length ? `禁止 ${condition.deny.join('、')}` : ''
  ].filter(Boolean);
  return parts.join('；') || UNRESTRICTED;
};

export const describeDimension = (dimension: string, value: unknown): string => {
  if (value === null || value === undefined) {
    return UNRESTRICTED;
  }
  if (dimension === 'time') {
    return (value as TimeCondition).windows?.length ? describeTime(value as TimeCondition) : UNRESTRICTED;
  }
  if (dimension === 'ip') {
    return describeIp(value as IpCondition);
  }
  if (dimension === 'systems') {
    return (value as string[]).length ? `仅 ${(value as string[]).join('、')}` : UNRESTRICTED;
  }
  return '无法识别的条件';
};

const dimensionLabel = (dimension: string): string => DIMENSION_LABELS[dimension as keyof typeof DIMENSION_LABELS] ?? dimension;

export const describeConditions = (conditions?: Conditions | null): string => {
  const parts = Object.entries(conditions ?? {})
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([dimension, value]) => `${dimensionLabel(dimension)} ${describeDimension(dimension, value)}`);
  return parts.join('；') || UNRESTRICTED;
};

export const describeScope = (scope?: DataScope | null, fallback = '全部数据'): string => {
  if (!scope?.dept) {
    return fallback;
  }
  if (scope.dept === 'custom') {
    return `自定义部门（${scope.deptIds?.length ?? 0} 个）`;
  }
  return DEPT_SCOPES.find(option => option.value === scope.dept)?.label ?? scope.dept;
};

export const hasOwn = (conditions: Conditions | null | undefined, dimension: string): boolean =>
  !!conditions && Object.prototype.hasOwnProperty.call(conditions, dimension);

export const describeGrant = (
  rule: GrantRule,
  role: { conditions?: Conditions | null; scope?: DataScope | null }
): { conditions: string; scope: string } => {
  const keys = [...new Set([...DIMENSIONS, ...Object.keys(rule.conditions ?? {})])];
  const roleConditions = role.conditions ?? {};
  const parts = keys
    .map(dimension => {
      const label = dimensionLabel(dimension);
      if (hasOwn(rule.conditions, dimension)) {
        return `${label} ${describeDimension(dimension, rule.conditions![dimension as keyof Conditions])}`;
      }
      return hasOwn(roleConditions, dimension) && roleConditions[dimension as keyof Conditions] !== null ? `${label} ${INHERITED}` : '';
    })
    .filter(Boolean);
  return {
    conditions: parts.join('；') || INHERITED,
    scope: rule.scope ? describeScope(rule.scope) : INHERITED
  };
};

export const linesToNetworks = (text: string): string[] =>
  text
    .split(/\r?\n|，|,/)
    .map(line => line.trim())
    .filter(Boolean);

export const networksToLines = (networks?: string[] | null): string => (networks ?? []).join('\n');
