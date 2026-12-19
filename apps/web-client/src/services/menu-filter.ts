import { isString } from 'lodash';
import { MenuItemConfig } from '@/configs/menu-configs/types';
import { checkPermission } from './permission';

const menuItemFilter = (menuItem: MenuItemConfig): MenuItemConfig | null => {
  if (isString(menuItem.permission)) {
    const hasPermission = checkPermission(menuItem.permission);
    if (hasPermission !== true) return null;
    else {
      if (Array.isArray(menuItem.children)) {
        const hasPermissionChildren = menuChildrenFilter(menuItem.children);
        if (hasPermissionChildren.length > 0) {
          return {
            ...menuItem,
            children: hasPermissionChildren
          };
        } else {
          return null;
        }
      } else {
        return menuItem;
      }
    }
  } else {
    if (Array.isArray(menuItem.children)) {
      const hasPermissionChildren = menuChildrenFilter(menuItem.children);
      if (hasPermissionChildren.length > 0) {
        return {
          ...menuItem,
          children: hasPermissionChildren
        };
      } else {
        return null;
      }
    } else {
      return menuItem;
    }
  }
};


const menuChildrenFilter = (menuChildren: MenuItemConfig[]): MenuItemConfig[] => {
  const hasPermissionMenuItems: MenuItemConfig[] = [];

  menuChildren.forEach(menuItem => {
    const item = menuItemFilter(menuItem);
    if (item !== null) {
      hasPermissionMenuItems.push(item);
    }
  });

  return hasPermissionMenuItems;
};


export default menuChildrenFilter;
