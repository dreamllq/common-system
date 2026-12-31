import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';
import ElementPlus from 'element-plus';

const hoisted = vi.hoisted(() => ({
  query: {} as Record<string, string>,
  replace: vi.fn(async () => undefined)
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: hoisted.query }),
  useRouter: () => ({ replace: hoisted.replace })
}));

import FormDialog from './FormDialog.vue';
import ListPanel from './ListPanel.vue';
import QueryField from './QueryField.vue';
import QueryFilter from './QueryFilter.vue';
import RowActions from './RowActions.vue';
import { useListQuery } from './useListQuery';
import { usePagination } from './usePagination';

const Global = { plugins: [ElementPlus] };

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
};

describe('usePagination', () => {
  it('loads a page, searches from the first page and follows size and page changes', async () => {
    const fetcher = vi.fn(async (query: { pageNo: number; pageSize: number }) => ({ list: [query.pageNo], total: 120 }));
    const pagination = usePagination<number>(fetcher, 20);

    pagination.pageNo.value = 2;
    await pagination.load();
    expect(pagination.list.value).toEqual([2]);
    expect(pagination.total.value).toBe(120);

    await pagination.search();
    expect(fetcher).toHaveBeenLastCalledWith({ pageNo: 1, pageSize: 20 });

    await pagination.onSizeChange(50);
    expect(fetcher).toHaveBeenLastCalledWith({ pageNo: 1, pageSize: 50 });

    await pagination.onCurrentChange(2);
    expect(fetcher).toHaveBeenLastCalledWith({ pageNo: 2, pageSize: 50 });
  });

  it('keeps only the latest answer when requests overlap and walks back into range after a delete', async () => {
    const first = deferred<{ list: string[]; total: number }>();
    const fetcher = vi
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue({ list: ['fresh'], total: 30 });
    const pagination = usePagination<string>(fetcher, 20);

    pagination.pageNo.value = 3;
    const slow = pagination.load();
    await pagination.load();
    expect(pagination.list.value).toEqual(['fresh']);

    first.resolve({ list: ['stale'], total: 900 });
    await slow;
    expect(pagination.list.value).toEqual(['fresh']);
    expect(pagination.total.value).toBe(30);
    expect(pagination.loading.value).toBe(false);

    await pagination.onCurrentChange(3);
    expect(pagination.pageNo.value).toBe(2);
    expect(fetcher).toHaveBeenLastCalledWith({ pageNo: 2, pageSize: 20 });
  });

  it('clears the list and stops loading when the request fails', async () => {
    const pagination = usePagination<string>(vi.fn(async () => Promise.reject(new Error('boom'))));
    await pagination.load();
    expect(pagination.list.value).toEqual([]);
    expect(pagination.loading.value).toBe(false);
  });
});

describe('useListQuery', () => {
  const setQuery = (query: Record<string, string>) => {
    for (const key of Object.keys(hoisted.query)) delete hoisted.query[key];
    Object.assign(hoisted.query, query);
  };

  beforeEach(() => {
    setQuery({});
    hoisted.replace.mockClear();
  });

  it('reads filters from the URL and copies them back compactly', async () => {
    setQuery({ username: 'li', tab: 'security' });
    const { state, applyFromRoute, sync } = useListQuery({ username: '', isActive: '' });

    expect(state).toEqual({ username: 'li', isActive: '' });
    expect(applyFromRoute()).toBe(false);

    state.username = 'wang';
    state.isActive = 'false';
    await sync();
    expect(hoisted.replace).toHaveBeenCalledWith({ query: { tab: 'security', username: 'wang', isActive: 'false' } });
  });

  it('reports a change made elsewhere, such as the back button', () => {
    const { state, applyFromRoute } = useListQuery({ name: '' });
    setQuery({ name: 'ops' });
    expect(applyFromRoute()).toBe(true);
    expect(state.name).toBe('ops');
  });
});

describe('QueryFilter', () => {
  const fields = (count: number) =>
    Array.from({ length: count }, (_, index) => h(QueryField, { label: `字段${index + 1}` }, () => h('input', { value: '' })));

  it('hides fields beyond the collapsed count and offers to expand them', async () => {
    const wrapper = mount(QueryFilter, { global: Global, slots: { default: () => fields(4) }, attachTo: document.body });
    await nextTick();
    const items = wrapper.findAll('.query-filter .el-form-item');
    expect(items).toHaveLength(4);
    expect(items[2].classes()).not.toContain('is-hidden');
    expect(items[3].classes()).toContain('is-hidden');
    expect(wrapper.find('.query-filter__actions').text()).toContain('展开');

    await wrapper.find('.query-filter__actions .el-button.is-link').trigger('click');
    expect(wrapper.findAll('.query-filter .el-form-item')[3].classes()).not.toContain('is-hidden');
    expect(wrapper.find('.query-filter__actions').text()).toContain('收起');
    wrapper.unmount();
  });

  it('does not offer expanding when everything fits', () => {
    const wrapper = mount(QueryFilter, { global: Global, slots: { default: () => fields(2) }, attachTo: document.body });
    expect(wrapper.find('.query-filter__actions .is-link').exists()).toBe(false);
    wrapper.unmount();
  });

  it('searches from the button, from Enter and resets only on 重置', async () => {
    const wrapper = mount(QueryFilter, {
      global: Global,
      slots: { default: () => h(QueryField, { label: '用户名' }, () => h('input')) },
      attachTo: document.body
    });
    await nextTick();
    await wrapper.find('.query-filter__actions .el-button--primary').trigger('click');
    await wrapper.find('input').trigger('keyup', { key: 'Enter' });
    await wrapper.findAll('.query-filter__actions .el-button')[0].trigger('click');
    expect(wrapper.emitted('search')).toHaveLength(2);
    expect(wrapper.emitted('reset')).toHaveLength(1);
    wrapper.unmount();
  });
});

describe('ListPanel', () => {
  it('renders the pager only when asked and forwards page events', async () => {
    const bare = mount(ListPanel, { global: Global, props: { pagination: false }, slots: { default: '<p>正文</p>' } });
    expect(bare.find('.el-pagination').exists()).toBe(false);

    const paged = mount(ListPanel, { global: Global, props: { pageNo: 2, pageSize: 20, total: 45 }, slots: { default: '<p>正文</p>' } });
    expect(paged.find('.el-pagination__total').text()).toContain('45');
    await paged.find('.el-pagination .btn-next').trigger('click');
    expect(paged.emitted('currentChange')).toEqual([[3]]);
    paged.unmount();
    bare.unmount();
  });
});

describe('FormDialog', () => {
  const Host = defineComponent({
    setup() {
      return () => h(FormDialog, { title: '编辑用户' }, () => h('p', '正文'));
    }
  });

  it('resolves true after a save and false after a cancel, never rejecting', async () => {
    const host = mount(Host, { global: Global, attachTo: document.body });
    const dialog = host.findComponent(FormDialog);
    const opened = (dialog.vm as unknown as { open: () => Promise<boolean> }).open();
    await flushPromises();
    expect(document.body.querySelector('.el-dialog__title')?.textContent).toBe('编辑用户');

    (dialog.vm as unknown as { close: (saved: boolean) => void }).close(true);
    await vi.waitFor(() => expect(opened).resolves.toBe(true));

    const cancelled = (dialog.vm as unknown as { open: () => Promise<boolean> }).open();
    await flushPromises();
    await document.body.querySelector<HTMLElement>('.el-dialog__footer .el-button')?.click();
    await vi.waitFor(() => expect(cancelled).resolves.toBe(false));
    host.unmount();
  });

  it('stays open when the page keeps it open or its save fails, and closes when it resolves', async () => {
    const onConfirm = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('bad')).mockResolvedValue(undefined);
    const wrapper = mount(FormDialog, {
      global: Global,
      attachTo: document.body,
      props: { title: '编辑用户', onConfirm },
      slots: { default: '<p>正文</p>' }
    });
    const opened = (wrapper.vm as unknown as { open: () => Promise<boolean> }).open();
    await flushPromises();
    const confirm = () => document.body.querySelectorAll<HTMLElement>('.el-dialog__footer .el-button')[1].click();

    confirm();
    await flushPromises();
    confirm();
    await flushPromises();
    expect(onConfirm).toHaveBeenCalledTimes(2);

    confirm();
    await vi.waitFor(() => expect(opened).resolves.toBe(true));
    wrapper.unmount();
  });
});

describe('RowActions', () => {
  const button = (wrapper: ReturnType<typeof mount>, label: string) =>
    wrapper.findAll('button').find(item => item.text().replace('更多', '').trim() === label);

  it('shows the first actions inline and folds the rest under 更多, skipping hidden ones', async () => {
    const onClick = vi.fn();
    const row = { id: 'u1' };
    const wrapper = mount(RowActions, {
      global: Global,
      attachTo: document.body,
      props: {
        row,
        actions: [
          { label: '编辑', onClick },
          { label: '隐藏', hidden: true, onClick },
          { label: '重置密码', onClick },
          { label: '删除', type: 'danger', onClick }
        ],
        max: 2
      }
    });
    expect(button(wrapper, '编辑')).toBeDefined();
    expect(button(wrapper, '重置密码')).toBeDefined();
    expect(button(wrapper, '隐藏')).toBeUndefined();
    expect(button(wrapper, '删除')).toBeUndefined();
    expect(wrapper.find('.row-actions__more').exists()).toBe(true);

    button(wrapper, '编辑')!.trigger('click');
    expect(onClick).toHaveBeenCalledWith(row);
    wrapper.unmount();
  });

  it('renders everything inline when there is nothing to fold', () => {
    const wrapper = mount(RowActions, {
      global: Global,
      props: { row: {}, actions: [{ label: '编辑', onClick: vi.fn() }] }
    });
    expect(wrapper.find('.row-actions__more').exists()).toBe(false);
  });
});
