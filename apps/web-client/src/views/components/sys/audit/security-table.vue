<template>
  <auto-pagination ref='paginationRef' :fetch-data='fetchData'>
    <template #default='{data, indexMethod}'>
      <auto-height-wrapper>
        <template #default='{size}'>
          <el-table :data='data' :height='size.height'>
            <el-table-column
              type='index'
              :index='indexMethod'
              width='60'
              label='序号' />
            <el-table-column
              prop='createDate'
              label='时间'
              width='170' />
            <el-table-column label='事件'>
              <template #default='{row}'>
                {{ actionLabel(row.action) }}
              </template>
            </el-table-column>
            <el-table-column label='结果'>
              <template #default='{row}'>
                <el-tag :type='resultTagType(row.result)'>
                  {{ resultLabel(row.result) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column
              prop='userId'
              label='账号'
              show-overflow-tooltip />
            <el-table-column
              prop='reason'
              label='原因'
              show-overflow-tooltip />
            <el-table-column
              prop='target'
              label='对象'
              show-overflow-tooltip />
            <el-table-column
              prop='ip'
              label='来源 IP'
              width='140' />
            <el-table-column
              prop='userAgent'
              label='浏览器'
              :formatter='({ userAgent }: { userAgent?: string | null }) => compact(userAgent)'
              show-overflow-tooltip />
          </el-table>
        </template>
      </auto-height-wrapper>
    </template>
  </auto-pagination>
</template>

<script setup lang="ts">
import { AutoPagination } from 'lc-vue-auto-pagination';
import { AutoHeightWrapper } from 'lc-vue-auto-height-wrapper';
import { onMounted, ref } from 'vue';
import { AuditService } from '@/services/api';
import { compact, resultLabel, resultTagType, timeRange } from './format';

let filterData: { userId?: string; action?: string; result?: string; range?: [string, string] | null } = {};

const paginationRef = ref();
const actionLabels = ref<Record<string, string>>({});

onMounted(async () => {
  const catalog = await AuditService.securityActionCatalog();
  actionLabels.value = Object.fromEntries(((catalog.data as { data?: { action: string; label: string }[] })?.data ?? []).map(item => [item.action, item.label]));
  paginationRef.value.refresh();
});

const actionLabel = (action: string) => actionLabels.value[action] ?? action;

const fetchData = async (option: { pageNo: number, pageSize: number } = { pageNo: 1, pageSize: 20 }) => {
  const res = await AuditService.securityEvents({
    query: { ...option, userId: filterData.userId, action: filterData.action, result: filterData.result, ...timeRange(filterData.range) }
  });
  return {
    list: res.data?.data.list ?? [],
    total: res.data?.data.count ?? 0
  };
};

const filter = (data: typeof filterData) => {
  filterData = data;
  paginationRef.value.refresh();
};

defineExpose({
  filter
});
</script>

<style scoped>

</style>
