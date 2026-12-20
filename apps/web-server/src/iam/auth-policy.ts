export const AUTH_POLICY = Symbol('AUTH_POLICY');

export type AccountKind = 'staff' | 'customer';

export interface AuthPolicy {
  cookieSecure: boolean;
  refreshCookiePath: string;
  accessTokenTtl: { cookie: number; bearer: number };
  idle: Record<AccountKind, number>;
  absolute: Record<AccountKind, number>;
  refreshGraceSeconds: number;
  accountStatusCacheSeconds: number;
  loginProtection: {
    windowSeconds: number;
    accountMaxFailures: number;
    accountLockSeconds: number;
    ipMaxFailures: number;
    ipLockSeconds: number;
  };
  password: {
    minLength: number;
    minCharacterClasses: number;
    history: number;
  };
  strictPermissions: boolean;
  permissionCacheSeconds: number;
  timeZone: string;
  highRiskRequired: boolean;
  highRiskWindowSeconds: number;
}

const DAY = 24 * 60 * 60;

function count(env: Record<string, string | undefined>, key: string, fallback: number): number {
  const value = Number(env[key]);
  return Number.isInteger(value) && value >= 0 ? value : fallback;
}

function seconds(env: Record<string, string | undefined>, key: string, fallback: number): number {
  const value = Number(env[key]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function loadAuthPolicy(env: Record<string, string | undefined> = process.env): AuthPolicy {
  const secure = env.LWS_AUTH_COOKIE_SECURE ?? (env.NODE_ENV === 'production' ? '1' : '0');
  return {
    cookieSecure: secure === '1',
    refreshCookiePath: '/api/auth',
    accessTokenTtl: {
      cookie: seconds(env, 'LWS_AUTH_ACCESS_TOKEN_TTL_SECONDS', 15 * 60),
      bearer: seconds(env, 'LWS_AUTH_BEARER_TOKEN_TTL_SECONDS', 12 * 60 * 60)
    },
    idle: {
      staff: seconds(env, 'LWS_AUTH_STAFF_IDLE_SECONDS', 30 * 60),
      customer: seconds(env, 'LWS_AUTH_CUSTOMER_IDLE_SECONDS', 30 * DAY)
    },
    absolute: {
      staff: seconds(env, 'LWS_AUTH_STAFF_ABSOLUTE_SECONDS', 12 * 60 * 60),
      customer: seconds(env, 'LWS_AUTH_CUSTOMER_ABSOLUTE_SECONDS', 30 * DAY)
    },
    refreshGraceSeconds: 30,
    accountStatusCacheSeconds: 60,
    loginProtection: {
      windowSeconds: seconds(env, 'LWS_AUTH_LOGIN_FAILURE_WINDOW_SECONDS', 15 * 60),
      accountMaxFailures: count(env, 'LWS_AUTH_LOGIN_MAX_FAILURES', 5),
      accountLockSeconds: count(env, 'LWS_AUTH_LOGIN_LOCK_SECONDS', 15 * 60),
      ipMaxFailures: count(env, 'LWS_AUTH_LOGIN_IP_MAX_FAILURES', 30),
      ipLockSeconds: count(env, 'LWS_AUTH_LOGIN_IP_LOCK_SECONDS', 15 * 60)
    },
    password: {
      minLength: seconds(env, 'LWS_AUTH_PASSWORD_MIN_LENGTH', 8),
      minCharacterClasses: count(env, 'LWS_AUTH_PASSWORD_MIN_CLASSES', 3),
      history: count(env, 'LWS_AUTH_PASSWORD_HISTORY', 5)
    },
    strictPermissions: (env.LWS_AUTH_STRICT_PERMISSIONS ?? '1') === '1',
    permissionCacheSeconds: seconds(env, 'LWS_AUTH_PERMISSION_CACHE_SECONDS', 60),
    timeZone: env.LWS_AUTH_TIMEZONE || 'Asia/Shanghai',
    highRiskRequired: (env.LWS_AUTH_HIGH_RISK_REQUIRED ?? '1') === '1',
    highRiskWindowSeconds: seconds(env, 'LWS_AUTH_HIGH_RISK_WINDOW_SECONDS', 5 * 60)
  };
}
