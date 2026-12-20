export interface PermissionDefinition {
  key: string;
  name: string;
}

export const PERMISSIONS: PermissionDefinition[] = [
  { key: 'users_read', name: '用户管理-查询' },
  { key: 'users_create', name: '用户管理-创建' },
  { key: 'users_update', name: '用户管理-更新' },
  { key: 'users_delete', name: '用户管理-删除' },
  { key: 'roles_read', name: '角色管理-查询' },
  { key: 'roles_create', name: '角色管理-创建' },
  { key: 'roles_update', name: '角色管理-更新' },
  { key: 'roles_delete', name: '角色管理-删除' },
  { key: 'identity_read', name: '第三方登录-查询' },
  { key: 'identity_write', name: '第三方登录-修改' },
  { key: 'system_read', name: '系统管理-查询' },
  { key: 'system_write', name: '系统管理-修改' },
  { key: 'system_delete', name: '系统管理-删除' },
  { key: 'department_read', name: '部门管理-查询' },
  { key: 'department_write', name: '部门管理-修改' },
  { key: 'department_delete', name: '部门管理-删除' },
  { key: 'resources_read', name: '资源管理-查询' },
  { key: 'resources_create', name: '资源管理-创建' },
  { key: 'resources_update', name: '资源管理-更新' },
  { key: 'resources_delete', name: '资源管理-删除' },
  { key: 'setting_read', name: '系统设置-查询' },
  { key: 'setting_write', name: '系统设置-修改' },
  { key: 'weixin_read', name: '微信应用-查询' },
  { key: 'weixin_write', name: '微信应用-修改' },
  { key: 'weixin_delete', name: '微信应用-删除' },
  { key: 'audit_read', name: '安全审计-查询' },
  { key: 'sensitive_mobile', name: '敏感字段-手机号明文' },
  { key: 'file_read', name: '文件-查询' },
  { key: 'file_write', name: '文件-上传' },
  { key: 'fs_read', name: '文件管理-查询' },
  { key: 'fs_write', name: '文件管理-修改' },
  { key: 'fs_delete', name: '文件管理-删除' },
  { key: 'ai_read', name: 'AI 能力-查询' },
  { key: 'ai_write', name: 'AI 能力-修改' },
  { key: 'ai_delete', name: 'AI 能力-删除' },
  { key: 'bi_read', name: '数据分析-查询' },
  { key: 'bi_write', name: '数据分析-修改' },
  { key: 'bi_delete', name: '数据分析-删除' },
  { key: 'forum_read', name: '论坛板块-查询' },
  { key: 'forum_write', name: '论坛板块-修改' },
  { key: 'forum_delete', name: '论坛板块-删除' },
  { key: 'mall_read', name: '商城管理-查询' },
  { key: 'mall_write', name: '商城管理-修改' },
  { key: 'mall_delete', name: '商城管理-删除' },
];

const NAMES = new Map(
  PERMISSIONS.map((permission) => [permission.key, permission.name]),
);

export const permissionName = (key: string): string => NAMES.get(key) ?? key;

export const moduleOf = (key: string): string | null =>
  /^[a-z][a-z0-9]*_/.test(key) ? key.slice(0, key.indexOf('_')) : null;
