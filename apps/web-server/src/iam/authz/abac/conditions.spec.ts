import { describe, expect, it } from 'vitest';
import {
  describeWindows,
  evaluateConditions,
  ipInNetworks,
  isConditionDimension,
  isValidClock,
  isValidNetwork,
  isValidTimeZone,
  mergeConditions,
  minuteOfWeek,
  normalizeAddress,
  withinTime,
  type ConditionContext,
  type Conditions,
  type TimeCondition,
} from './conditions';

const SHANGHAI = 'Asia/Shanghai';

const context = (
  now: string,
  overrides: Partial<ConditionContext> = {},
): ConditionContext => ({
  now: new Date(now),
  ip: '203.0.113.9',
  system: 'console',
  timeZone: SHANGHAI,
  ...overrides,
});

const WORK_HOURS: TimeCondition = {
  windows: [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }],
};

describe('time windows', () => {
  it('place a moment on the week of the configured time zone', () => {
    expect(minuteOfWeek(new Date('2026-12-20T16:30:00Z'), SHANGHAI)).toBe(
      0 * 1440 + 0 * 60 + 30,
    );
    expect(minuteOfWeek(new Date('2026-12-20T16:30:00Z'), 'UTC')).toBe(
      6 * 1440 + 16 * 60 + 30,
    );
    expect(minuteOfWeek(new Date('2026-12-25T02:00:00Z'), SHANGHAI)).toBe(
      4 * 1440 + 10 * 60,
    );
  });

  it('let a working day start on the minute and end before the closing minute', () => {
    expect(withinTime(WORK_HOURS, context('2026-12-14T01:00:00Z'))).toBe(true);
    expect(withinTime(WORK_HOURS, context('2026-12-14T00:59:00Z'))).toBe(false);
    expect(withinTime(WORK_HOURS, context('2026-12-14T09:59:00Z'))).toBe(true);
    expect(withinTime(WORK_HOURS, context('2026-12-14T10:00:00Z'))).toBe(false);
  });

  it('keep the weekend out and follow the week of the time zone, not the server', () => {
    expect(withinTime(WORK_HOURS, context('2026-12-19T02:00:00Z'))).toBe(false);
    expect(withinTime(WORK_HOURS, context('2026-12-18T17:00:00Z'))).toBe(false);
    expect(
      withinTime(
        { ...WORK_HOURS, timeZone: 'UTC' },
        context('2026-12-18T17:00:00Z'),
      ),
    ).toBe(true);
    expect(withinTime(WORK_HOURS, context('2026-12-21T02:00:00Z'))).toBe(true);
  });

  it('treat a window that ends before it starts as running past midnight', () => {
    const night = { windows: [{ from: '22:00', to: '06:00' }] };
    expect(withinTime(night, context('2026-12-14T15:00:00Z'))).toBe(true);
    expect(withinTime(night, context('2026-12-14T21:59:00Z'))).toBe(true);
    expect(withinTime(night, context('2026-12-14T22:00:00Z'))).toBe(false);
    expect(withinTime(night, context('2026-12-14T05:59:00Z'))).toBe(false);
  });

  it('lets a night window started on Sunday wrap around into monday', () => {
    const sundayNight = {
      windows: [{ days: [7 as const], from: '22:00', to: '02:00' }],
    };
    expect(withinTime(sundayNight, context('2026-12-20T15:00:00Z'))).toBe(true);
    expect(withinTime(sundayNight, context('2026-12-20T16:30:00Z'))).toBe(true);
    expect(withinTime(sundayNight, context('2026-12-20T18:30:00Z'))).toBe(
      false,
    );
    expect(withinTime(sundayNight, context('2026-12-20T13:00:00Z'))).toBe(
      false,
    );
    expect(withinTime(sundayNight, context('2026-12-19T15:00:00Z'))).toBe(
      false,
    );
  });

  it('reads equal start and end as the whole day', () => {
    expect(
      withinTime(
        { windows: [{ from: '00:00', to: '00:00' }] },
        context('2026-12-19T03:00:00Z'),
      ),
    ).toBe(true);
  });

  it('never lets a malformed clock, an empty window list or an unknown time zone through', () => {
    expect(
      withinTime(
        { windows: [{ from: '9:00', to: '18:00' }] },
        context('2026-12-14T02:00:00Z'),
      ),
    ).toBe(false);
    expect(withinTime({ windows: [] }, context('2026-12-14T02:00:00Z'))).toBe(
      false,
    );
    expect(
      withinTime(
        { ...WORK_HOURS, timeZone: 'Mars/Olympus' },
        context('2026-12-14T02:00:00Z'),
      ),
    ).toBe(false);
    expect(isValidClock('24:00')).toBe(false);
    expect(isValidClock('23:59')).toBe(true);
    expect(isValidTimeZone('Asia/Shanghai')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });

  it('describes the windows for people', () => {
    expect(
      describeWindows({
        windows: [
          { days: [1, 3, 5], from: '08:30', to: '12:00' },
          { from: '13:00', to: '18:00' },
        ],
      }),
    ).toBe('周一周三周五 08:30-12:00；每天 13:00-18:00');
  });
});

describe('ip networks', () => {
  it('match an address against ranges, single addresses and the other address family', () => {
    expect(ipInNetworks('10.2.3.4', ['10.0.0.0/8'])).toBe(true);
    expect(ipInNetworks('10.2.3.4', ['192.168.0.0/16', '10.1.0.0/16'])).toBe(
      false,
    );
    expect(ipInNetworks('10.1.2.3', ['10.1.0.0/16', '10.1.2.3'])).toBe(true);
    expect(ipInNetworks('2001:db8::1', ['2001:db8::/32'])).toBe(true);
    expect(ipInNetworks('2001:db8::1', ['10.0.0.0/8'])).toBe(false);
  });

  it('judge an ipv4 address forwarded as an ipv6 mapped address as ipv4', () => {
    expect(ipInNetworks('::ffff:10.2.3.4', ['10.0.0.0/8'])).toBe(true);
    expect(ipInNetworks('::ffff:203.0.113.9', ['10.0.0.0/8'])).toBe(false);
  });

  it('say no for a missing address, an unparsable address and ignore entries nobody can parse', () => {
    expect(ipInNetworks(null, ['0.0.0.0/0'])).toBe(false);
    expect(ipInNetworks('not-an-address', ['0.0.0.0/0'])).toBe(false);
    expect(ipInNetworks('10.2.3.4', undefined)).toBe(false);
    expect(ipInNetworks('10.2.3.4', ['10.0.0.0/33', '10.2.3.4'])).toBe(true);
  });

  it('print an address the way people write it', () => {
    expect(normalizeAddress('::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeAddress('::ffff:10.1.2.3')).toBe('10.1.2.3');
    expect(normalizeAddress('2001:db8:0:0:0:0:0:1')).toBe('2001:db8::1');
    expect(normalizeAddress('not-an-address')).toBe('not-an-address');
    expect(normalizeAddress(null)).toBeNull();
    expect(normalizeAddress(undefined)).toBeNull();
  });

  it('tell a usable network from a typo', () => {
    expect(isValidNetwork('10.0.0.0/8')).toBe(true);
    expect(isValidNetwork(' 192.168.1.1 ')).toBe(true);
    expect(isValidNetwork('2001:db8::/32')).toBe(true);
    expect(isValidNetwork('10.0.0.0/33')).toBe(false);
    expect(isValidNetwork('10.0.0')).toBe(false);
    expect(isValidNetwork('')).toBe(false);
    expect(isValidNetwork(42)).toBe(false);
  });
});

describe('evaluateConditions', () => {
  it('allows everything when there is no condition at all', () => {
    expect(evaluateConditions(null, context('2026-12-19T02:00:00Z'))).toEqual({
      allowed: true,
      failures: [],
    });
    expect(
      evaluateConditions(
        { time: null, ip: null },
        context('2026-12-19T02:00:00Z'),
      ),
    ).toEqual({ allowed: true, failures: [] });
  });

  it('names the window and the current moment when the time does not fit', () => {
    const result = evaluateConditions(
      { time: WORK_HOURS },
      context('2026-12-19T02:00:00Z'),
    );

    expect(result.allowed).toBe(false);
    expect(result.failures).toEqual([
      {
        dimension: 'time',
        reason: expect.stringMatching(
          /^仅允许 周一周二周三周四周五 09:00-18:00（Asia\/Shanghai），当前 .*10:00/,
        ),
      },
    ]);
  });

  it('treats a time condition without windows as allowing nothing', () => {
    expect(
      evaluateConditions(
        { time: { windows: [] } },
        context('2026-12-14T02:00:00Z'),
      ).failures,
    ).toEqual([{ dimension: 'time', reason: '没有配置任何允许的时段' }]);
  });

  it('lets a deny list win over an allow list and reports which one rejected the address', () => {
    const ip = { allow: ['0.0.0.0/0'], deny: ['203.0.113.0/24'] };
    expect(
      evaluateConditions({ ip }, context('2026-12-14T02:00:00Z')).failures,
    ).toEqual([
      { dimension: 'ip', reason: '来源地址 203.0.113.9 在禁止的网段内' },
    ]);
    expect(
      evaluateConditions(
        { ip: { allow: ['10.0.0.0/8'] } },
        context('2026-12-14T02:00:00Z'),
      ).failures,
    ).toEqual([
      { dimension: 'ip', reason: '来源地址 203.0.113.9 不在允许的网段内' },
    ]);
    expect(
      evaluateConditions({ ip: { allow: [] } }, context('2026-12-14T02:00:00Z'))
        .allowed,
    ).toBe(true);
    expect(
      evaluateConditions({ ip }, context('2026-12-14T02:00:00Z', { ip: null }))
        .failures[0].reason,
    ).toContain('来源地址 未知');
  });

  it('holds back a request from a system the condition does not name', () => {
    expect(
      evaluateConditions(
        { systems: ['client'] },
        context('2026-12-14T02:00:00Z'),
      ).failures,
    ).toEqual([
      {
        dimension: 'systems',
        reason: '仅允许从 client 访问，当前来自 console',
      },
    ]);
    expect(
      evaluateConditions(
        { systems: ['console'] },
        context('2026-12-14T02:00:00Z'),
      ).allowed,
    ).toBe(true);
  });

  it('collects every failed dimension and fails closed for one it cannot interpret', () => {
    const result = evaluateConditions(
      { time: WORK_HOURS, device: 'trusted' } as never,
      context('2026-12-19T02:00:00Z'),
    );

    expect(result.allowed).toBe(false);
    expect(result.failures.map((failure) => failure.dimension)).toEqual([
      'device',
      'time',
    ]);
    expect(result.failures[0].reason).toBe('无法识别的条件，按不满足处理');
    expect(isConditionDimension('time')).toBe(true);
    expect(isConditionDimension('device')).toBe(false);
  });
});

describe('mergeConditions', () => {
  it('takes every dimension from the role when the grant says nothing', () => {
    expect(
      mergeConditions(
        { time: WORK_HOURS, ip: { allow: ['10.0.0.0/8'] } },
        undefined,
      ),
    ).toEqual({ time: WORK_HOURS, ip: { allow: ['10.0.0.0/8'] } });
    expect(mergeConditions(null, undefined)).toBeNull();
  });

  it('overrides only the dimensions the grant names and clears one with null', () => {
    const merged = mergeConditions(
      { time: WORK_HOURS, ip: { allow: ['10.0.0.0/8'] } },
      { time: null, systems: ['client'] },
    );

    expect(merged).toEqual({
      time: null,
      ip: { allow: ['10.0.0.0/8'] },
      systems: ['client'],
    });
  });

  it('carries a dimension nobody interprets instead of dropping it silently', () => {
    expect(mergeConditions({ device: 'trusted' } as never, {})).toEqual({
      device: 'trusted',
    });
    expect(mergeConditions(null, { device: 'trusted' } as never)).toEqual({
      device: 'trusted',
    });
  });
});
