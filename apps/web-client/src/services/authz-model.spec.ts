import { describe, expect, it } from 'vitest';
import { describeConditions, describeGrant, describeScope, describeTime, linesToNetworks, networksToLines, type GrantRule } from './authz-model';

describe('access condition descriptions', () => {
  it('name the days and the hours of every window', () => {
    expect(
      describeTime({
        windows: [
          { days: [1, 3, 5], from: '08:30', to: '12:00' },
          { from: '13:00', to: '18:00' }
        ]
      })
    ).toBe('周一周三周五 08:30-12:00；每天 13:00-18:00');
  });

  it('summarise the conditions of a role in one line', () => {
    expect(describeConditions(null)).toBe('不限制');
    expect(describeConditions({ time: null })).toBe('不限制');
    expect(
      describeConditions({
        time: { windows: [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }] },
        ip: { allow: ['10.0.0.0/8'], deny: ['10.9.0.0/16'] },
        systems: ['console']
      })
    ).toBe('访问时段 周一周二周三周四周五 09:00-18:00；来源网络 仅 10.0.0.0/8；禁止 10.9.0.0/16；来源系统 仅 console');
    expect(describeConditions({ ip: { allow: [] } })).toBe('来源网络 不限制');
    expect(describeConditions({ device: 'trusted' } as never)).toBe('device 无法识别的条件');
  });

  it('name the data range', () => {
    expect(describeScope(null)).toBe('全部数据');
    expect(describeScope(undefined, '继承角色')).toBe('继承角色');
    expect(describeScope({ dept: 'custom', deptIds: ['a', 'b'] })).toBe('自定义部门（2 个）');
    expect(describeScope({ dept: 'dept_and_below' })).toBe('本部门及以下数据');
  });

  it('show for a grant rule which dimensions follow the role, which are lifted and which are narrowed', () => {
    const role = { conditions: { time: { windows: [{ from: '09:00', to: '18:00' }] }, ip: { allow: ['10.0.0.0/8'] } }, scope: { dept: 'all' as const } };

    expect(describeGrant({ resourceKey: 'a' }, role)).toEqual({
      conditions: '访问时段 继承角色；来源网络 继承角色',
      scope: '继承角色'
    });
    expect(describeGrant({ resourceKey: 'a', conditions: { time: null }, scope: { dept: 'self' } }, role)).toEqual({
      conditions: '访问时段 不限制；来源网络 继承角色',
      scope: '仅本人数据'
    });
    expect(describeGrant({ resourceKey: 'a', conditions: { ip: { deny: ['127.0.0.1'] } } }, { conditions: null, scope: null })).toEqual({
      conditions: '来源网络 禁止 127.0.0.1',
      scope: '继承角色'
    });
  });

  it('turn a text block into networks and back', () => {
    expect(linesToNetworks(' 10.0.0.0/8 \n192.168.1.1，,2001:db8::/32\r\n')).toEqual(['10.0.0.0/8', '192.168.1.1', '2001:db8::/32']);
    expect(networksToLines(['10.0.0.0/8', '192.168.1.1'])).toBe('10.0.0.0/8\n192.168.1.1');
    expect(networksToLines(undefined)).toBe('');
  });

  it('type a rule without casts', () => {
    const rule: GrantRule = { resourceKey: 'users_read', conditions: { time: null }, scope: { dept: 'dept' } };
    expect(rule.resourceKey).toBe('users_read');
  });
});
