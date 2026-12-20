import { describe, expect, it } from 'vitest';
import { parseTrustedProxies } from './trusted-proxies';

describe('parseTrustedProxies', () => {
  it('reads the comma separated addresses and ranges of the environment', () => {
    expect(parseTrustedProxies('10.0.0.0/8, 192.168.1.1 ,2001:db8::/32')).toEqual(['10.0.0.0/8', '192.168.1.1', '2001:db8::/32']);
  });

  it('trusts nothing when nothing is configured', () => {
    expect(parseTrustedProxies(undefined)).toEqual([]);
    expect(parseTrustedProxies('')).toEqual([]);
    expect(parseTrustedProxies(' , ')).toEqual([]);
  });
});
