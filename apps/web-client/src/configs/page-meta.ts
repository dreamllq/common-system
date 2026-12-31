import type { MenuItemConfig } from './menu-configs/types';
import menuList from './menu-configs/index';

/** `full` pages manage their own height (editors, file trees, chat); `page` pages get the standard frame. */
export type PageLayout = 'page' | 'full';

export interface PageMeta {
  title: string;
  /** One line about what the page is for; search shows it, the page header shows it only when `explain` is set. */
  description?: string;
  layout?: PageLayout;
  explain?: boolean;
}

const FULL_PAGE_ROUTES = new Set(['fs', 'chat-client', 'online-editor-md', 'online-editor-rich-txt']);



/** What every page calls itself and says about itself. The shell, breadcrumbs and search read it. */
const META: Record<string, PageMeta> = {
  welcome: { title: '工作台', description: '你的账号、待办的安全事项和常用入口' },
  'sys-users': { title: '用户管理', description: '后台账号与客户账号、部门归属、角色与可登录的系统' },
  'sys-role': { title: '角色管理', description: '角色决定权限、访问条件和数据范围' },
  'sys-resources': { title: '权限资源', description: '权限键目录；代码声明的键自动登记，手工添加的键可以删除' },
  'sys-department': { title: '部门管理', description: '组织结构；数据范围按部门树展开' },
  'sys-system': { title: '接入系统', description: '可以登录的系统及其启用状态；账号和角色都可以归属到某个系统' },
  'sys-identity-provider': { title: '第三方登录', description: '为本系统接入微信、QQ、钉钉、飞书登录；启用后登录页出现对应的按钮，密钥保存后不再显示', explain: true },
  'sys-audit': { title: '安全审计', description: '登录、越权、口令与身份验证等安全事件，以及写操作记录' },
  'sys-authz-explain': { title: '权限诊断', description: '逐个角色解释某个账号为什么能用或不能用某个权限', explain: true },
  'sys-setting': { title: '系统设置', description: '短信等平台参数' },
  account: { title: '账号绑定', description: '把第三方账号绑到当前账号，或解绑' },
  fs: { title: '文件', description: '文件与目录', layout: 'full' },
  bi: { title: '数据分析', description: '数据、图表与视图' },
  'bi-data-setting': { title: '数据设置', description: '数据管理的结构与规则' },
  'bi-chart-setting': { title: '图表设置', description: '图表的字段与样式' },
  'bi-view-setting': { title: '视图设置', description: '视图的布局' },
  'bi-data': { title: '数据管理', description: '数据分析的数据源与结构' },
  'bi-chart': { title: '图表管理', description: '数据分析的图表' },
  'bi-view': { title: '视图管理', description: '数据分析的视图' },
  'weixin-management-center': { title: '管理中心', description: '公众号与小程序应用' },
  'weixin-pay': { title: '支付管理', description: '微信支付商户与 API v3 凭据' },
  'official-account-management': { title: '公众号管理', description: '选择公众号后维护其配置、模板与用户' },
  'mini-program-management': { title: '小程序管理', description: '选择小程序后维护其配置与用户' },
  'official-account-management-info': { title: '公众号信息', description: '公众号基础配置' },
  'official-account-management-template': { title: '消息模板', description: '公众号消息模板' },
  'official-account-management-users': { title: '公众号用户', description: '关注公众号的用户' },
  'mini-program-management-info': { title: '小程序信息', description: '小程序基础配置' },
  'mini-program-management-users': { title: '小程序用户', description: '小程序用户' },
  'mall-home': { title: '首页管理', description: '商城首页内容' },
  'mall-good-group': { title: '商品分组', description: '商品分组的树形结构' },
  'mall-shop': { title: '店铺管理', description: '店铺' },
  'mall-good': { title: '商品管理', description: '商品与分组、店铺的关系' },
  'forum-section': { title: '板块管理', description: '论坛板块' },
  'forum-post': { title: '帖子管理', description: '论坛帖子' },
  'forum-comment': { title: '评论管理', description: '论坛评论' },
  demo: { title: '演示', description: '组件与示例' },
  'chat-client': { title: '消息', description: '会话与联系人', layout: 'full' },
  'ai-service-type': { title: '服务类型', description: 'AI 服务类型' },
  'ai-baidu': { title: '百度千帆', description: '百度千帆账号、服务、会话与识别任务' },
  'ai-aliyun': { title: '阿里云百炼', description: '阿里云百炼账号、服务、会话与识别任务' },
  'online-editor-md': { title: 'Markdown 编辑器', description: '在线 Markdown', layout: 'full' },
  'online-editor-rich-txt': { title: '富文本编辑器', description: '在线富文本', layout: 'full' }
};

const titleOf = (key: string): string => META[key]?.title ?? key;
const labelOf = (item: MenuItemConfig): string => item.label || titleOf(item.key);

const GROUP_ICONS: Record<string, string> = {
  IAM: 'User',
  SYS: 'Setting',
  forum: 'ChatLineSquare',
  chat: 'ChatDotRound',
  ai: 'MagicStick'
};

/** Groups that never had an icon in the menu config get one, so the sidebar reads evenly. */
export const iconOf = (item: MenuItemConfig): string | null => item.icon ?? GROUP_ICONS[item.key] ?? null;

export const pageMeta = (name: unknown): PageMeta => {
  const key = typeof name === 'string' ? name : '';
  return { layout: FULL_PAGE_ROUTES.has(key) ? 'full' : 'page', ...(META[key] ?? { title: titleOf(key) }) };
};

export interface Crumb {
  key: string;
  label: string;
}

/** The chain of menu entries that lead to a route: group, item, and the page itself when it is a sub page. */
export const breadcrumbsOf = (name: unknown, items: MenuItemConfig[] = menuList): Crumb[] => {
  const key = typeof name === 'string' ? name : '';
  for (const item of items) {
    if (item.key === key) {
      return [{ key: item.key, label: labelOf(item) }];
    }
    for (const child of item.children ?? []) {
      if (child.key === key) {
        return [{ key: item.key, label: labelOf(item) }, { key: child.key, label: labelOf(child) }];
      }
      if ((child.subPages ?? []).includes(key)) {
        return [
          { key: item.key, label: labelOf(item) },
          { key: child.key, label: labelOf(child) },
          { key, label: titleOf(key) }
        ];
      }
    }
    if ((item.subPages ?? []).includes(key)) {
      return [{ key: item.key, label: labelOf(item) }, { key, label: titleOf(key) }];
    }
  }
  return [{ key, label: titleOf(key) }];
};

/** The menu entry a route belongs to; sub pages highlight the entry they were reached from. */
export const menuKeyOf = (name: unknown, items: MenuItemConfig[] = menuList): string | null => {
  const key = typeof name === 'string' ? name : '';
  for (const item of items) {
    if (item.key === key || (item.subPages ?? []).includes(key)) {
      return item.key;
    }
    for (const child of item.children ?? []) {
      if (child.key === key || (child.subPages ?? []).includes(key)) {
        return child.key;
      }
    }
  }
  return null;
};

export interface SearchEntry {
  key: string;
  label: string;
  group: string;
}

export const searchEntries = (items: MenuItemConfig[] = menuList): SearchEntry[] =>
  items.flatMap(item => {
    const own = item.children?.length ? [] : [{ key: item.key, label: labelOf(item), group: labelOf(item) }];
    const children = (item.children ?? []).map(child => ({ key: child.key, label: labelOf(child), group: labelOf(item) }));
    return [...own, ...children];
  });
