<template>
  <ListPanel
    :loading='active.loading.value'
    :page-no='active.pageNo.value'
    :page-size='active.pageSize.value'
    :total='active.total.value'
    @size-change='onSizeChange'
    @current-change='onCurrentChange'>
    <el-tabs
      v-model='tab'
      class='audit-tabs'>
      <el-tab-pane
        label='安全事件'
        name='security'>
        <div class='audit-filter'>
          <QueryFilter
            :collapsed-count='4'
            @search='onSecuritySearch'
            @reset='onSecurityReset'>
            <QueryField label='账号'>
              <biz-user-select
                v-model='securityFilters.sUserId'
                placeholder='全部账号' />
            </QueryField>
            <QueryField label='事件'>
              <el-select
                v-model='securityFilters.sAction'
                placeholder='全部事件'
                clearable>
                <el-option
                  v-for='item in catalog'
                  :key='item.action'
                  :label='item.label'
                  :value='item.action' />
              </el-select>
            </QueryField>
            <QueryField label='结果'>
              <el-select
                v-model='securityFilters.sResult'
                placeholder='全部结果'
                clearable>
                <el-option
                  v-for='(label, result) in RESULT_LABELS'
                  :key='result'
                  :label='label'
                  :value='result' />
              </el-select>
            </QueryField>
            <QueryField
              label='时间'
              :span='2'>
              <el-date-picker
                v-model='securityRange'
                type='datetimerange'
                value-format='YYYY-MM-DDTHH:mm:ss[Z]'
                start-placeholder='开始时间'
                end-placeholder='结束时间'
                clearable />
            </QueryField>
          </QueryFilter>
        </div>
        <el-table :data='security.list.value'>
          <el-table-column
            label='时间'
            min-width='160'>
            <template #default='{ row }'>
              <span class='ui-text-mono'>{{ formatDateTime(row.createDate) }}</span>
            </template>
          </el-table-column>
          <el-table-column
            label='事件'
            min-width='150'>
            <template #default='{ row }'>
              {{ actionLabel(row.action) }}
            </template>
          </el-table-column>
          <el-table-column label='结果'>
            <template #default='{ row }'>
              <StatusTag :tone='resultTagType(row.result)'>
                {{ resultLabel(row.result) }}
              </StatusTag>
            </template>
          </el-table-column>
          <el-table-column
            label='账号'
            min-width='150'
            show-overflow-tooltip>
            <template #default='{ row }'>
              <span class='ui-text-mono'>{{ row.userId || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            label='原因'
            min-width='220'
            show-overflow-tooltip>
            <template #default='{ row }'>
              {{ row.reason || '-' }}
            </template>
          </el-table-column>
          <el-table-column
            label='对象'
            min-width='140'
            show-overflow-tooltip>
            <template #default='{ row }'>
              {{ row.target || '-' }}
            </template>
          </el-table-column>
          <el-table-column
            label='来源 IP'
            min-width='130'>
            <template #default='{ row }'>
              <span class='ui-text-mono'>{{ row.ip || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            label='浏览器'
            min-width='200'
            show-overflow-tooltip>
            <template #default='{ row }'>
              {{ compact(row.userAgent) }}
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
      <el-tab-pane
        label='写操作记录'
        name='requests'>
        <div class='audit-filter'>
          <QueryFilter
            :collapsed-count='4'
            @search='onRequestSearch'
            @reset='onRequestReset'>
            <QueryField label='账号'>
              <biz-user-select
                v-model='requestFilters.rUserId'
                placeholder='全部账号' />
            </QueryField>
            <QueryField label='方法'>
              <el-select
                v-model='requestFilters.rMethod'
                placeholder='全部方法'
                clearable>
                <el-option
                  v-for='method in METHODS'
                  :key='method'
                  :label='method'
                  :value='method' />
              </el-select>
            </QueryField>
            <QueryField label='路径'>
              <el-input
                v-model='requestFilters.rPath'
                placeholder='路径关键字'
                clearable />
            </QueryField>
            <QueryField
              label='时间'
              :span='2'>
              <el-date-picker
                v-model='requestRange'
                type='datetimerange'
                value-format='YYYY-MM-DDTHH:mm:ss[Z]'
                start-placeholder='开始时间'
                end-placeholder='结束时间'
                clearable />
            </QueryField>
          </QueryFilter>
        </div>
        <el-table :data='requests.list.value'>
          <el-table-column
            label='时间'
            min-width='160'>
            <template #default='{ row }'>
              <span class='ui-text-mono'>{{ formatDateTime(row.createDate) }}</span>
            </template>
          </el-table-column>
          <el-table-column label='方法'>
            <template #default='{ row }'>
              <StatusTag :tone='methodTone(row.method)'>
                {{ row.method }}
              </StatusTag>
            </template>
          </el-table-column>
          <el-table-column
            label='路径'
            min-width='260'
            show-overflow-tooltip>
            <template #default='{ row }'>
              <span class='ui-text-mono'>{{ row.path }}</span>
            </template>
          </el-table-column>
          <el-table-column
            label='账号'
            min-width='150'
            show-overflow-tooltip>
            <template #default='{ row }'>
              <span class='ui-text-mono'>{{ row.userId || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            label='来源 IP'
            min-width='130'>
            <template #default='{ row }'>
              <span class='ui-text-mono'>{{ row.ip || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            label='浏览器'
            min-width='220'
            show-overflow-tooltip>
            <template #default='{ row }'>
              {{ compact(row.userAgent) }}
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>
  </ListPanel>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ListPanel, QueryField, QueryFilter, StatusTag, useListQuery, usePagination, type Pagination, type StatusTone } from '@/components/ui';
import { AuditService } from '@/services/api';
import { formatDateTime } from '@/services/format';
import BizUserSelect from '@/views/components/sys/users/user-select.vue';
import { RESULT_LABELS, compact, resultLabel, resultTagType } from './format';

type Row = Record<string, any>;
type Range = [string, string] | null;

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const methodTone = (method: string): StatusTone => (method === 'GET' ? 'neutral' : method === 'DELETE' ? 'danger' : 'brand');

const tab = ref<'security' | 'requests'>('security');
const catalog = ref<{ action: string; label: string }[]>([]);
const actionLabels = ref<Record<string, string>>({});

const securityQuery = useListQuery({ sUserId: '', sAction: '', sResult: '', sFrom: '', sTo: '' });
const requestQuery = useListQuery({ rUserId: '', rMethod: '', rPath: '', rFrom: '', rTo: '' });
const securityFilters = securityQuery.state;
const requestFilters = requestQuery.state;

const securityRange = ref<Range>(securityFilters.sFrom && securityFilters.sTo ? [securityFilters.sFrom, securityFilters.sTo] : null);
const requestRange = ref<Range>(requestFilters.rFrom && requestFilters.rTo ? [requestFilters.rFrom, requestFilters.rTo] : null);

/** Empty filters stay out of the request so the server never parses an empty date. */
const compactQuery = (query: Record<string, unknown>) => Object.fromEntries(Object.entries(query).filter(([, value]) => value !== '' && value !== null && value !== undefined));

const security = usePagination<Row>(async query => {
  const res = await AuditService.securityEvents({
    query: compactQuery({ ...query, userId: securityFilters.sUserId, action: securityFilters.sAction, result: securityFilters.sResult, from: securityFilters.sFrom, to: securityFilters.sTo }) as never
  });
  return { list: res.data?.data.list ?? [], total: res.data?.data.count ?? 0 };
});

const requests = usePagination<Row>(async query => {
  const res = await AuditService.requestLogs({
    query: compactQuery({ ...query, userId: requestFilters.rUserId, method: requestFilters.rMethod, path: requestFilters.rPath, from: requestFilters.rFrom, to: requestFilters.rTo }) as never
  });
  return { list: res.data?.data.list ?? [], total: res.data?.data.count ?? 0 };
});

const active = computed<Pagination>(() => (tab.value === 'security' ? security : requests));

const onSecuritySearch = async () => {
  securityFilters.sFrom = securityRange.value?.[0] ?? '';
  securityFilters.sTo = securityRange.value?.[1] ?? '';
  await securityQuery.sync();
  await security.search();
};

const onSecurityReset = async () => {
  securityFilters.sUserId = '';
  securityFilters.sAction = '';
  securityFilters.sResult = '';
  securityFilters.sFrom = '';
  securityFilters.sTo = '';
  securityRange.value = null;
  await onSecuritySearch();
};

const onRequestSearch = async () => {
  requestFilters.rFrom = requestRange.value?.[0] ?? '';
  requestFilters.rTo = requestRange.value?.[1] ?? '';
  await requestQuery.sync();
  await requests.search();
};

const onRequestReset = async () => {
  requestFilters.rUserId = '';
  requestFilters.rMethod = '';
  requestFilters.rPath = '';
  requestFilters.rFrom = '';
  requestFilters.rTo = '';
  requestRange.value = null;
  await onRequestSearch();
};

const onSizeChange = (size: number) => active.value.onSizeChange(size);
const onCurrentChange = (page: number) => active.value.onCurrentChange(page);

const actionLabel = (action: string) => actionLabels.value[action] ?? action;

watch(tab, value => {
  if (value === 'requests' && requests.total.value === 0) {
    requests.load();
  }
});

AuditService.securityActionCatalog().then(res => {
  catalog.value = (res.data as { data?: { action: string; label: string }[] })?.data ?? [];
  actionLabels.value = Object.fromEntries(catalog.value.map(item => [item.action, item.label]));
});

security.load();
</script>

<style lang="scss" scoped>
.audit-tabs {
  :deep(.el-tabs__header) {
    margin: 0;
    padding: 0 var(--layout-card-padding);
  }

  :deep(.el-tabs__content) {
    padding: 0;
  }
}

.audit-filter {
  border-bottom: 1px solid var(--color-border);
}
</style>

<route>
  {
    "name":"sys-audit",
    "meta": {
      "permission": "audit_read"
    }
  }
</route>
