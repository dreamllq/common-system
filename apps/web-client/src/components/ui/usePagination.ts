import { ref, type Ref } from 'vue';

export interface PageQuery {
  pageNo: number;
  pageSize: number;
}

export interface PageResult<T> {
  list: T[];
  total: number;
}

/** Page state for one list: loads in order, ignores stale answers and keeps the page inside the range. */
export const usePagination = <T>(fetcher: (query: PageQuery) => Promise<PageResult<T>>, initialPageSize = 20) => {
  const list = ref<T[]>([]) as Ref<T[]>;
  const total = ref(0);
  const pageNo = ref(1);
  const pageSize = ref(initialPageSize);
  const loading = ref(false);
  let sequence = 0;

  const load = async (): Promise<void> => {
    const current = ++sequence;
    loading.value = true;
    try {
      const result = await fetcher({ pageNo: pageNo.value, pageSize: pageSize.value });
      if (current !== sequence) return;
      list.value = result.list ?? [];
      total.value = result.total ?? 0;
      const last = Math.max(1, Math.ceil(total.value / pageSize.value));
      if (pageNo.value > last) {
        pageNo.value = last;
        await load();
      }
    } catch {
      if (current === sequence) {
        list.value = [];
        total.value = 0;
      }
    } finally {
      if (current === sequence) loading.value = false;
    }
  };

  const search = (): Promise<void> => {
    pageNo.value = 1;
    return load();
  };

  const onSizeChange = (size: number): Promise<void> => {
    pageSize.value = size;
    pageNo.value = 1;
    return load();
  };

  const onCurrentChange = (page: number): Promise<void> => {
    pageNo.value = page;
    return load();
  };

  return { list, total, pageNo, pageSize, loading, load, search, onSizeChange, onCurrentChange };
};

export type Pagination = ReturnType<typeof usePagination>;
