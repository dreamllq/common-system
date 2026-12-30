import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ElButton, ElMessageBox } from 'element-plus';
import FilterBar from './FilterBar.vue';
import PageContainer from './PageContainer.vue';
import PanelCard from './PanelCard.vue';
import StatusTag from './StatusTag.vue';
import TableToolbar from './TableToolbar.vue';
import { confirmAction } from './use-confirm';

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'sys-users' }),
  useRouter: () => ({ push: vi.fn() })
}));

describe('ui primitives', () => {
  it('names a page from its route meta and lets the page override it', () => {
    const fromRoute = mount(PageContainer, { attachTo: document.body });
    expect(fromRoute.find('h1').text()).toBe('用户管理');
    expect(fromRoute.text()).toContain('后台账号与客户账号');

    const custom = mount(PageContainer, { props: { title: '自定义', description: '说明' } });
    expect(custom.find('h1').text()).toBe('自定义');
    expect(custom.text()).toContain('说明');
  });

  it('renders the header actions only when the page provides them', () => {
    const bare = mount(PageContainer);
    const withActions = mount(PageContainer, { slots: { actions: '<button>新建</button>' } });
    expect(bare.find('.page__actions').exists()).toBe(false);
    expect(withActions.find('.page__actions button').text()).toBe('新建');
  });

  it('shows a panel with and without a header and can drop its padding', () => {
    const plain = mount(PanelCard, { slots: { default: '<p>正文</p>' } });
    const headed = mount(PanelCard, {
      props: { title: '账号', description: '概览', flush: true },
      slots: { default: '<p>正文</p>', actions: '<button>操作</button>' }
    });
    expect(plain.find('.panel__header').exists()).toBe(false);
    expect(plain.find('.panel__body').text()).toBe('正文');
    expect(headed.find('.panel__title').text()).toBe('账号');
    expect(headed.find('.panel__description').text()).toBe('概览');
    expect(headed.find('.panel__actions button').text()).toBe('操作');
    expect(headed.find('.panel--flush').exists()).toBe(true);
  });

  it('lays a filter bar out with optional actions', () => {
    const bare = mount(FilterBar, { slots: { default: '<input />' } });
    const acting = mount(FilterBar, { slots: { default: '<input />', actions: '<button>查询</button>' } });
    expect(bare.find('.filter-bar__fields input').exists()).toBe(true);
    expect(bare.find('.filter-bar__actions').exists()).toBe(false);
    expect(acting.find('.filter-bar__actions button').text()).toBe('查询');
  });

  it('carries a left group and optional right actions in a table toolbar', () => {
    const toolbar = mount(TableToolbar, { slots: { default: '<span>批量</span>', actions: '<button>刷新</button>' } });
    expect(toolbar.find('.table-toolbar__left span').text()).toBe('批量');
    expect(toolbar.find('.table-toolbar__actions button').text()).toBe('刷新');
    expect(mount(TableToolbar, { slots: { default: '<span>x</span>' } }).find('.table-toolbar__actions').exists()).toBe(false);
  });

  it('paints a status with one of the agreed tones', () => {
    const tag = mount(StatusTag, { props: { tone: 'danger' }, slots: { default: '已停用' } });
    expect(tag.find('.status-tag--danger').exists()).toBe(true);
    expect(tag.text()).toBe('已停用');
    expect(tag.find('.status-tag__dot').exists()).toBe(true);
  });
});

describe('confirmAction', () => {
  it('asks with a red confirm button for a destructive action and resolves on confirm', async () => {
    const confirm = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as never);

    await expect(confirmAction({ title: '删除账号', message: '无法恢复', danger: true, confirmText: '删除' })).resolves.toBeUndefined();

    expect(confirm).toHaveBeenCalledWith('无法恢复', '删除账号', expect.objectContaining({ confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' }));
  });

  it('rejects with cancel when the user backs out, so callers keep their await', async () => {
    vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel');

    await expect(confirmAction({ title: '退出', message: '确认退出吗？' })).rejects.toBe('cancel');
  });

  it('uses a neutral button for an ordinary question', async () => {
    const confirm = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel');

    await confirmAction({ title: '导出', message: '导出当前筛选结果？' }).catch(() => undefined);

    expect(confirm).toHaveBeenCalledWith('导出当前筛选结果？', '导出', expect.objectContaining({ confirmButtonClass: 'el-button--primary', confirmButtonText: '确定' }));
  });

  it('exposes the primary button for pages that import it directly', () => {
    expect(ElButton).toBeDefined();
  });
});
