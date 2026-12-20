import { describe, expect, it } from 'vitest';
import {
  ALL_DATA,
  DEPT_SCOPE_LABELS,
  describeScope,
  EVERYTHING,
  mergeScopes,
  normalizeScope,
} from './scope';

describe('data scope', () => {
  it('falls back to everything when nothing or something unusable is stored', () => {
    expect(normalizeScope(null)).toEqual(ALL_DATA);
    expect(normalizeScope(undefined)).toEqual(ALL_DATA);
    expect(normalizeScope({ dept: 'everywhere' as never })).toEqual(ALL_DATA);
    expect(normalizeScope({ dept: 'custom' })).toEqual(ALL_DATA);
    expect(normalizeScope({ dept: 'custom', deptIds: [] })).toEqual(ALL_DATA);
  });

  it('keeps a custom range as the distinct list of its departments and drops the list for the other types', () => {
    expect(
      normalizeScope({ dept: 'custom', deptIds: ['d2', 'd1', 'd2', ''] }),
    ).toEqual({ dept: 'custom', deptIds: ['d2', 'd1'] });
    expect(normalizeScope({ dept: 'dept', deptIds: ['d1'] })).toEqual({
      dept: 'dept',
    });
    expect(normalizeScope({ dept: 'dept_and_below' })).toEqual({
      dept: 'dept_and_below',
    });
    expect(normalizeScope({ dept: 'self' })).toEqual({ dept: 'self' });
  });

  it('gives everything as soon as one matching grant is unrestricted', () => {
    expect(mergeScopes([{ dept: 'self' }, { dept: 'all' }])).toEqual(
      EVERYTHING,
    );
    expect(mergeScopes([])).toEqual({
      all: false,
      selfOnly: true,
      ownDept: false,
      ownDeptAndBelow: false,
      deptIds: [],
    });
  });

  it('unions the ranges of every matching grant and only falls back to the own data when nothing wider matched', () => {
    expect(
      mergeScopes([
        { dept: 'custom', deptIds: ['d3'] },
        { dept: 'self' },
        { dept: 'custom', deptIds: ['d1', 'd3'] },
      ]),
    ).toEqual({
      all: false,
      selfOnly: false,
      ownDept: false,
      ownDeptAndBelow: false,
      deptIds: ['d1', 'd3'],
    });
    expect(mergeScopes([{ dept: 'dept' }, { dept: 'self' }])).toEqual({
      all: false,
      selfOnly: false,
      ownDept: true,
      ownDeptAndBelow: false,
      deptIds: [],
    });
    expect(
      mergeScopes([
        { dept: 'dept_and_below' },
        { dept: 'custom', deptIds: ['d9'] },
      ]),
    ).toEqual({
      all: false,
      selfOnly: false,
      ownDept: true,
      ownDeptAndBelow: true,
      deptIds: ['d9'],
    });
    expect(mergeScopes([{ dept: 'self' }, { dept: 'self' }])).toEqual({
      all: false,
      selfOnly: true,
      ownDept: false,
      ownDeptAndBelow: false,
      deptIds: [],
    });
  });

  it('names every type in words', () => {
    expect(DEPT_SCOPE_LABELS).toEqual({
      all: '全部数据',
      custom: '自定义部门',
      dept: '本部门数据',
      dept_and_below: '本部门及以下数据',
      self: '仅本人数据',
    });
    expect(describeScope({ dept: 'custom', deptIds: ['d1', 'd2'] })).toBe(
      '自定义部门（2 个部门）',
    );
    expect(describeScope({ dept: 'self' })).toBe('仅本人数据');
  });
});
