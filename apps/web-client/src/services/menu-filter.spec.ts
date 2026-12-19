import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { MenuItemConfig } from '@/configs/menu-configs/types';
import menuFilter from './menu-filter';
import { checkPermission } from './permission';

vi.mock('./permission', () => ({ checkPermission: vi.fn() }));

const item = (key: string, permission?: string, children?: MenuItemConfig[] | null): MenuItemConfig => ({
  key,
  label: key,
  permission,
  children
});

describe('menuFilter', () => {
  it('keeps items that need no permission', () => {
    expect(menuFilter([item('welcome'), item('fs')])).toEqual([item('welcome'), item('fs')]);
  });

  it('keeps children of an unpinned parent that pass on their own', () => {
    const checkPermissionMock = checkPermission as Mock;
    checkPermissionMock.mockImplementation((key: string) => key === 'users_read');

    const result = menuFilter([item('SYS', undefined, [item('sys-users', 'users_read'), item('sys-roles', 'roles_read')])]);

    expect(result).toEqual([{ ...item('SYS', undefined, null), children: [item('sys-users', 'users_read')] }]);
    expect(checkPermissionMock).toHaveBeenCalledWith('users_read');
    expect(checkPermissionMock).toHaveBeenCalledWith('roles_read');
  });

  it('drops an item the user has no permission for', () => {
    (checkPermission as Mock).mockReturnValue(false);

    expect(menuFilter([item('sys-users', 'users_read'), item('welcome')])).toEqual([item('welcome')]);
  });

  it('drops a parent whose children are all filtered out', () => {
    (checkPermission as Mock).mockReturnValue(false);

    expect(menuFilter([item('SYS', undefined, [item('sys-users', 'users_read')]), item('welcome')])).toEqual([
      item('welcome')
    ]);
  });

  it('drops a permitted parent when none of its children is visible', () => {
    (checkPermission as Mock).mockImplementation((key: string) => key === 'sys_read');

    expect(menuFilter([item('SYS', 'sys_read', [item('sys-users', 'users_read')])])).toEqual([]);
  });

  it('treats a parent without a permission key as visible even when it has children', () => {
    (checkPermission as Mock).mockReturnValue(true);

    expect(menuFilter([item('BI', undefined, [item('bi-data'), item('bi-chart')])])).toHaveLength(1);
  });

  it('does not mutate the input and returns fresh objects for changed parents', () => {
    (checkPermission as Mock).mockImplementation((key: string) => key !== 'users_read');
    const parent = item('SYS', undefined, [item('sys-users', 'users_read'), item('sys-roles')]);

    const result = menuFilter([parent]);

    expect(parent.children).toHaveLength(2);
    expect(result[0]).not.toBe(parent);
    expect(result[0].children).toEqual([item('sys-roles')]);
  });

  it('returns an empty list for an empty menu', () => {
    expect(menuFilter([])).toEqual([]);
  });
});
