import { describe, expect, it } from 'vitest';
import { breadcrumbsOf, iconOf, menuKeyOf, pageMeta, searchEntries } from './page-meta';

const items = [
  { key: 'welcome', label: '首页' },
  {
    key: 'SYS',
    label: '系统管理',
    children: [
      { key: 'sys-users', label: '用户管理' },
      { key: 'sys-authz-explain', label: '权限诊断' }
    ]
  },
  { key: 'bi', label: 'BI', children: [{ key: 'bi-data', label: '数据管理', subPages: ['bi-data-setting'] }] }
];

describe('page meta', () => {
  it('names a page and falls back to the route name', () => {
    expect(pageMeta('sys-users')).toEqual({ layout: 'page', title: '用户管理', description: '后台账号与客户账号、部门归属、角色与可登录的系统' });
    expect(pageMeta('bi-data-setting')).toEqual({ layout: 'page', title: '数据设置', description: '数据管理的结构与规则' });
    expect(pageMeta('nowhere')).toEqual({ layout: 'page', title: 'nowhere' });
    expect(pageMeta('fs').layout).toBe('full');
    expect(pageMeta('chat-client').layout).toBe('full');
    expect(pageMeta('sys-role').title).toBe('角色维护');
    expect(pageMeta(undefined)).toEqual({ layout: 'page', title: '' });
  });

  it('builds the trail group, entry and page', () => {
    expect(breadcrumbsOf('sys-users', items)).toEqual([
      { key: 'SYS', label: '系统管理' },
      { key: 'sys-users', label: '用户管理' }
    ]);
    expect(breadcrumbsOf('welcome', items)).toEqual([{ key: 'welcome', label: '首页' }]);
    expect(breadcrumbsOf('bi-data', items)).toEqual([
      { key: 'bi', label: 'BI' },
      { key: 'bi-data', label: '数据管理' }
    ]);
    expect(breadcrumbsOf('bi-data-setting', items)).toEqual([
      { key: 'bi', label: 'BI' },
      { key: 'bi-data', label: '数据管理' },
      { key: 'bi-data-setting', label: '数据设置' }
    ]);
  });

  it('highlights the menu entry a route belongs to, sub pages included', () => {
    expect(menuKeyOf('sys-authz-explain', items)).toBe('sys-authz-explain');
    expect(menuKeyOf('bi-data-setting', items)).toBe('bi-data');
    expect(menuKeyOf('nowhere', items)).toBeNull();
  });

  it('offers every reachable page to the search, grouped by its menu group', () => {
    expect(searchEntries(items)).toEqual([
      { key: 'welcome', label: '首页', group: '首页' },
      { key: 'sys-users', label: '用户管理', group: '系统管理' },
      { key: 'sys-authz-explain', label: '权限诊断', group: '系统管理' },
      { key: 'bi-data', label: '数据管理', group: 'BI' }
    ]);
  });
  it('gives groups without an icon one of the agreed icons and keeps the configured ones', () => {
    expect(iconOf(items[1])).toBe('Setting');
    expect(iconOf({ key: 'bi', label: 'BI', icon: 'DataLine' })).toBe('DataLine');
    expect(iconOf({ key: 'unknown', label: 'x' })).toBeNull();
  });
});
