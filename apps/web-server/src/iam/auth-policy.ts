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
}

const DAY = 24 * 60 * 60;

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
    accountStatusCacheSeconds: 60
  };
}
