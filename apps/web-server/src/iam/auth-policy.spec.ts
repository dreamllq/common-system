import { describe, expect, it } from 'vitest';
import { readCookie, safeEqual } from './http';
import { loadAuthPolicy } from './auth-policy';

describe('loadAuthPolicy', () => {
  it('applies the documented defaults', () => {
    expect(loadAuthPolicy({ NODE_ENV: 'test' })).toEqual({
      cookieSecure: false,
      refreshCookiePath: '/api/auth',
      accessTokenTtl: { cookie: 900, bearer: 43200 },
      idle: { staff: 1800, customer: 2592000 },
      absolute: { staff: 43200, customer: 2592000 },
      refreshGraceSeconds: 30,
      accountStatusCacheSeconds: 60,
      loginProtection: {
        windowSeconds: 900,
        accountMaxFailures: 5,
        accountLockSeconds: 900,
        ipMaxFailures: 30,
        ipLockSeconds: 900
      },
      password: { minLength: 8, minCharacterClasses: 3, history: 5 },
      strictPermissions: true,
      permissionCacheSeconds: 60,
      timeZone: 'Asia/Shanghai',
      highRiskRequired: true,
      highRiskWindowSeconds: 300
    });
  });

  it('lets the step-up for high-risk operations be switched off or given another window', () => {
    expect(loadAuthPolicy({ LWS_AUTH_HIGH_RISK_REQUIRED: '0' })).toMatchObject({ highRiskRequired: false, highRiskWindowSeconds: 300 });
    expect(loadAuthPolicy({ LWS_AUTH_HIGH_RISK_WINDOW_SECONDS: '30' }).highRiskWindowSeconds).toBe(30);
  });

  it('takes the time zone of access windows from the environment', () => {
    expect(loadAuthPolicy({ LWS_AUTH_TIMEZONE: 'Europe/Berlin' }).timeZone).toBe('Europe/Berlin');
    expect(loadAuthPolicy({ LWS_AUTH_TIMEZONE: '' }).timeZone).toBe('Asia/Shanghai');
  });

  it('secures cookies in production and honours overrides', () => {
    const policy = loadAuthPolicy({
      NODE_ENV: 'production',
      LWS_AUTH_COOKIE_SECURE: '0',
      LWS_AUTH_ACCESS_TOKEN_TTL_SECONDS: '300',
      LWS_AUTH_STAFF_IDLE_SECONDS: '900',
      LWS_AUTH_CUSTOMER_IDLE_SECONDS: 'nonsense'
    });

    expect(policy.cookieSecure).toBe(false);
    expect(policy.accessTokenTtl.cookie).toBe(300);
    expect(policy.idle.staff).toBe(900);
    expect(policy.idle.customer).toBe(2592000);
  });
});

describe('cookie helpers', () => {
  it('reads the named cookie out of a header and decodes its value', () => {
    const header = 'other=1; lws_access_token=a.b%20c; lws_refresh_token=; empty';

    expect(readCookie(header, 'lws_access_token')).toBe('a.b c');
    expect(readCookie(header, 'lws_refresh_token')).toBe('');
    expect(readCookie(header, 'empty')).toBeUndefined();
    expect(readCookie(header, 'missing')).toBeUndefined();
    expect(readCookie(undefined, 'x')).toBeUndefined();
    expect(readCookie(['a=1'], 'a')).toBeUndefined();
  });

  it('compares csrf tokens without leaking their content through timing', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'ab')).toBe(false);
    expect(safeEqual(undefined, undefined)).toBe(false);
    expect(safeEqual('', '')).toBe(false);
  });
});
