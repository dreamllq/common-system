import { describe, expect, it } from 'vitest';
import { formatBytes, formatDateTime, shorten } from './format';

describe('format', () => {
  it('prints dates in the local zone and keeps strings it cannot parse', () => {
    expect(formatDateTime('2026-12-20T02:05:00.000Z')).toMatch(/^2026-12-20 \d{2}:\d{2}$/);
    expect(formatDateTime('')).toBe('-');
    expect(formatDateTime(undefined)).toBe('-');
    expect(formatDateTime('昨天')).toBe('昨天');
  });

  it('prints sizes with a unit people know', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes('x')).toBe('-');
  });

  it('elides the middle of long identifiers', () => {
    expect(shorten('0123456789abcdef0123', 4, 4)).toBe('0123…0123');
    expect(shorten('short', 4, 4)).toBe('short');
    expect(shorten(null)).toBe('-');
  });
});
