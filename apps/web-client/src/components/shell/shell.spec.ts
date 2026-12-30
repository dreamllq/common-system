import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';

type Account = Record<string, unknown> | null;
type Entry = { key: string; label: string; group: string };

const hoisted = vi.hoisted(() => ({
  user: { id: 'u1', nickName: '小明', kind: 'staff', dept: { name: '研发' } } as Account,
  entries: [] as Entry[],
  push: vi.fn(async () => undefined)
}));

vi.mock('@/services/user', () => ({ getUser: () => hoisted.user, init: async () => undefined }));
vi.mock('@/services/permission', () => ({ init: async () => undefined }));
vi.mock('@/services/menu-filter', () => ({ default: (items: unknown[]) => items }));
vi.mock('@/configs/menu-configs/index', () => ({ default: [] }));
vi.mock('@/configs/page-meta', () => ({
  pageMeta: () => ({ title: '用户管理' }),
  breadcrumbsOf: () => [{ key: 'sys', label: '系统管理' }, { key: 'sys-users', label: '用户管理' }],
  menuKeyOf: () => 'sys-users',
  searchEntries: () => hoisted.entries
}));
vi.mock('@/services/auth-session', () => ({ clearAuth: vi.fn() }));
vi.mock('@/services/session', () => ({ toLogin: vi.fn() }));
vi.mock('@/services/password-change', () => ({
  openPasswordChange: vi.fn(),
  isPasswordChangeVisible: { value: false },
  isPasswordChangeRequired: { value: false },
  dismissPasswordChange: vi.fn()
}));
vi.mock('@/services/api', () => ({ AuthService: { logout: vi.fn(async () => undefined) } }));
vi.mock('vue-router', () => ({ useRoute: () => ({ name: 'sys-users' }), useRouter: () => ({ push: hoisted.push }) }));
vi.mock('element-plus', async (original) => {
  const actual = await original<typeof import('element-plus')>();
  return { ...actual, ElMessageBox: { confirm: vi.fn(async () => undefined) } };
});

import AppShell from './AppShell.vue';
import CommandPalette from './CommandPalette.vue';
import { useTheme } from './use-theme';
import { ElMessageBox } from 'element-plus';

const Global = {
  stubs: {
    RouterLink: { template: '<a><slot /></a>' },
    RouterView: true,
    'el-dropdown': { template: '<div><slot /><slot name="dropdown" /></div>' },
    ElDropdownMenu: { template: '<div><slot /></div>' },
    ElDropdownItem: {
      props: ['command'],
      emits: ['command'],
      template: `<button class='item'><slot /></button>`
    }
  }
};

describe('AppShell', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('greets the signed-in account with its kind and department', async () => {
    const wrapper = mount(AppShell, { global: Global, attachTo: document.body });
    await flushPromises();

    expect(wrapper.find('.shell__user-name').text()).toBe('小明');
    expect(wrapper.find('.shell__user-card').text()).toContain('员工 · 研发');
    expect(wrapper.findAll('.shell__crumb').map(item => item.text())).toEqual(['系统管理', '用户管理']);
    expect(wrapper.find('.shell__loading').exists()).toBe(false);
  });

  it('sends the user to the account page, the password dialog or the logout flow', async () => {
    const wrapper = mount(AppShell, { global: Global, attachTo: document.body });
    await flushPromises();
    const commands = wrapper.findAll('.item');
    expect(commands.map(item => item.text())).toEqual(['账号绑定', '修改密码', '退出登录']);

    await (wrapper.vm as unknown as { onUserCommand: (command: string) => Promise<void> }).onUserCommand('logout');
    await flushPromises();
    expect(ElMessageBox.confirm).toHaveBeenCalledWith('确认退出登录吗？', '退出登录');
  });

  it('filters the pages while typing and opens the chosen one', async () => {
    hoisted.entries = [
      { key: 'sys-users', label: '用户管理', group: '系统管理' },
      { key: 'sys-roles', label: '角色维护', group: '系统管理' },
      { key: 'bi-data', label: '数据管理', group: 'BI' }
    ];
    const push = vi.fn(async () => undefined);
    const wrapper = mount(CommandPalette, { props: { modelValue: true, entries: hoisted.entries }, attachTo: document.body });
    await flushPromises();
    const pushMock = hoisted.push;
    const input = wrapper.find('input');
    await input.setValue('角色');
    expect(wrapper.findAll('.palette__item').map(item => item.find('.palette__label').text())).toEqual(['角色维护']);
    await wrapper.find('.palette__item').trigger('click');
    expect(pushMock).toHaveBeenCalledWith({ name: 'sys-roles' });
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]]);
  });

  it('remembers the theme across sessions', async () => {
    const theme = useTheme();
    theme.toggle();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('lws-theme')).toBe('dark');
    theme.toggle();
    expect(document.documentElement.dataset.theme).toBe('light');
    await nextTick();
  });
});
