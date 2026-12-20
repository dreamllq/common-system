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
            <el-table-column
              prop='method'
              label='方法'
              width='90' />
            <el-table-column
              prop='path'
              label='路径'
              show-overflow-tooltip />
            <el-table-column
              prop='userId'
              label='账号'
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
import { compact, timeRange } from './format';

let filterData: { userId?: string; method?: string; path?: string; range?: [string, string] | null } = {};

const paginationRef = ref();

onMounted(() => {
  paginationRef.value.refresh();
});

const fetchData = async (option: { pageNo: number, pageSize: number } = { pageNo: 1, pageSize: 20 }) => {
  const res = await AuditService.requestLogs({
    query: { ...option, userId: filterData.userId, method: filterData.method, path: filterData.path, ...timeRange(filterData.range) }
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
