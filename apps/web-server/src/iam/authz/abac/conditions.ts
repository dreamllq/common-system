import ipaddr from 'ipaddr.js';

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

export type ConditionDimension = keyof Conditions;

export interface ConditionContext {
  now: Date;
  ip: string | null;
  system: string;
  timeZone: string;
}

export interface ConditionFailure {
  dimension: string;
  reason: string;
}

export interface ConditionResult {
  allowed: boolean;
  failures: ConditionFailure[];
}

export const CONDITION_DIMENSIONS: ConditionDimension[] = [
  'time',
  'ip',
  'systems',
];

export const DIMENSION_LABELS: Record<ConditionDimension, string> = {
  time: '访问时段',
  ip: '来源网络',
  systems: '来源系统',
};

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六',
  7: '周日',
};

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
const ALL_WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const WEEKDAY_INDEX: Record<string, Weekday> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatter = (timeZone: string): Intl.DateTimeFormat => {
  let instance = formatters.get(timeZone);
  if (!instance) {
    instance = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    formatters.set(timeZone, instance);
  }
  return instance;
};

export const isConditionDimension = (key: string): key is ConditionDimension =>
  (CONDITION_DIMENSIONS as string[]).includes(key);

export const isValidTimeZone = (timeZone: string): boolean => {
  try {
    formatter(timeZone).format(new Date());
    return true;
  } catch {
    formatters.delete(timeZone);
    return false;
  }
};

export const isValidClock = (value: unknown): value is string =>
  typeof value === 'string' && CLOCK.test(value);

export function minuteOfWeek(date: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  );
  return (
    (WEEKDAY_INDEX[parts.weekday] - 1) * MINUTES_PER_DAY +
    Number(parts.hour) * 60 +
    Number(parts.minute)
  );
}

export const normalizeAddress = (address: string | null | undefined): string | null => {
  if (!address) {
    return null;
  }
  try {
    return ipaddr.process(address).toString();
  } catch {
    return address;
  }
};

export const isValidNetwork = (network: unknown): boolean => {
  if (typeof network !== 'string' || network.trim().length === 0) {
    return false;
  }
  const value = network.trim();
  if (value.includes('/')) {
    try {
      ipaddr.parseCIDR(value);
      return true;
    } catch {
      return false;
    }
  }
  return ipaddr.isValid(value);
};

type Address = ipaddr.IPv4 | ipaddr.IPv6;

const sameKindMatch = (
  address: Address,
  range: Address,
  bits: number,
): boolean =>
  address.kind() === range.kind() &&
  (address as ipaddr.IPv4).match(range as ipaddr.IPv4, bits);

export function ipInNetworks(
  address: string | null | undefined,
  networks: string[] | undefined,
): boolean {
  if (!address || !networks) {
    return false;
  }
  let parsed: Address;
  try {
    parsed = ipaddr.process(address);
  } catch {
    return false;
  }
  return networks.some((network) => {
    const value = network.trim();
    try {
      if (value.includes('/')) {
        const [range, bits] = ipaddr.parseCIDR(value);
        return sameKindMatch(parsed, range, bits);
      }
      const single = ipaddr.process(value);
      return sameKindMatch(parsed, single, single.kind() === 'ipv4' ? 32 : 128);
    } catch {
      return false;
    }
  });
}

const clockMinutes = (value: unknown): number | null =>
  isValidClock(value)
    ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
    : null;

export function withinTime(
  condition: TimeCondition,
  context: ConditionContext,
): boolean {
  let current: number;
  try {
    current = minuteOfWeek(context.now, condition.timeZone || context.timeZone);
  } catch {
    return false;
  }
  return condition.windows.some((window) => {
    const from = clockMinutes(window.from);
    const to = clockMinutes(window.to);
    if (from === null || to === null) {
      return false;
    }
    const days =
      window.days && window.days.length > 0 ? window.days : ALL_WEEKDAYS;
    const start = (day: Weekday) => (day - 1) * MINUTES_PER_DAY + from;
    const end = (day: Weekday) =>
      start(day) +
      (to === from
        ? MINUTES_PER_DAY
        : (to - from + MINUTES_PER_DAY) % MINUTES_PER_DAY);
    return days.some((day) => {
      const begins = start(day);
      const finishes = end(day);
      if (day === 7 && finishes > MINUTES_PER_WEEK) {
        return current >= begins || current < finishes - MINUTES_PER_WEEK;
      }
      return current >= begins && current < finishes;
    });
  });
}

export const describeWindows = (condition: TimeCondition): string =>
  condition.windows
    .map((window) => {
      const days =
        window.days && window.days.length > 0
          ? window.days.map((day) => WEEKDAY_LABELS[day]).join('')
          : '每天';
      return `${days} ${window.from}-${window.to}`;
    })
    .join('；');

const describeTime = (
  condition: TimeCondition,
  context: ConditionContext,
): string => {
  const zone = condition.timeZone || context.timeZone;
  let now: string;
  try {
    now = formatter(zone).format(context.now);
  } catch {
    now = '无法识别的时间';
  }
  return `仅允许 ${describeWindows(condition)}（${zone}），当前 ${now}`;
};

export function evaluateConditions(
  conditions: Conditions | null | undefined,
  context: ConditionContext,
): ConditionResult {
  const failures: ConditionFailure[] = [];
  for (const key of Object.keys(conditions ?? {})) {
    if (!isConditionDimension(key)) {
      failures.push({ dimension: key, reason: '无法识别的条件，按不满足处理' });
    }
  }
  if (conditions?.time) {
    if (conditions.time.windows.length === 0) {
      failures.push({ dimension: 'time', reason: '没有配置任何允许的时段' });
    } else if (!withinTime(conditions.time, context)) {
      failures.push({
        dimension: 'time',
        reason: describeTime(conditions.time, context),
      });
    }
  }
  if (conditions?.ip) {
    if (ipInNetworks(context.ip, conditions.ip.deny)) {
      failures.push({
        dimension: 'ip',
        reason: `来源地址 ${context.ip ?? '未知'} 在禁止的网段内`,
      });
    } else if (
      conditions.ip.allow &&
      conditions.ip.allow.length > 0 &&
      !ipInNetworks(context.ip, conditions.ip.allow)
    ) {
      failures.push({
        dimension: 'ip',
        reason: `来源地址 ${context.ip ?? '未知'} 不在允许的网段内`,
      });
    }
  }
  if (conditions?.systems) {
    if (!conditions.systems.includes(context.system)) {
      failures.push({
        dimension: 'systems',
        reason: `仅允许从 ${conditions.systems.join('、')} 访问，当前来自 ${context.system}`,
      });
    }
  }
  return { allowed: failures.length === 0, failures };
}

export function mergeConditions(
  role: Conditions | null | undefined,
  override: Conditions | null | undefined,
): Conditions | null {
  const merged: Record<string, unknown> = {};
  const keys = new Set([
    ...Object.keys(override ?? {}),
    ...Object.keys(role ?? {}),
  ]);
  for (const key of keys) {
    merged[key] =
      override && Object.prototype.hasOwnProperty.call(override, key)
        ? override[key]
        : role?.[key];
  }
  return Object.keys(merged).length > 0 ? (merged as Conditions) : null;
}

export const conditionSource = (
  dimension: ConditionDimension,
  override: Conditions | null | undefined,
): 'grant' | 'role' | 'none' => {
  if (override && Object.prototype.hasOwnProperty.call(override, dimension)) {
    return 'grant';
  }
  return 'role';
};
