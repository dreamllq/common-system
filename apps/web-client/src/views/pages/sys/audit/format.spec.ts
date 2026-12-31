import { describe, expect, it } from 'vitest';
import { compact, resultLabel, resultTagType, timeRange } from './format';

describe('audit formatting', () => {
  it('labels results and picks a tag type for each', () => {
    expect(resultLabel('success')).toBe('成功');
    expect(resultLabel('failure')).toBe('失败');
    expect(resultLabel('denied')).toBe('拒绝');
    expect(resultLabel('something-new')).toBe('something-new');
    expect(resultTagType('success')).toBe('success');
    expect(resultTagType('failure')).toBe('danger');
    expect(resultTagType('denied')).toBe('warning');
    expect(resultTagType('unknown')).toBe('info');
  });

  it('turns a date range into the query bounds', () => {
    expect(timeRange(['2026-01-01T00:00:00Z', '2026-01-31T23:59:59Z'])).toEqual({ from: '2026-01-01T00:00:00Z', to: '2026-01-31T23:59:59Z' });
    expect(timeRange(null)).toEqual({});
    expect(timeRange(undefined)).toEqual({});
  });

  it('shortens long text for the table cells', () => {
    expect(compact('x'.repeat(200))).toBe(`${'x'.repeat(120)}…`);
    expect(compact('short')).toBe('short');
    expect(compact(undefined)).toBe('');
    expect(compact(null)).toBe('');
  });
});
