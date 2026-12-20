<template>
  <el-container direction='vertical'>
    <el-tabs v-model='activeTab'>
      <el-tab-pane
        label='安全事件'
        name='security'>
        <el-aside>
          <biz-security-filter @search='onSecuritySearch' />
        </el-aside>
        <el-container style='margin-top: 16px;'>
          <el-main style='padding: 0'>
            <biz-security-table ref='securityTableRef' />
          </el-main>
        </el-container>
      </el-tab-pane>
      <el-tab-pane
        label='写操作记录'
        name='requests'>
        <el-aside>
          <biz-request-filter @search='onRequestSearch' />
        </el-aside>
        <el-container style='margin-top: 16px;'>
          <el-main style='padding: 0'>
            <biz-request-table ref='requestTableRef' />
          </el-main>
        </el-container>
      </el-tab-pane>
    </el-tabs>
  </el-container>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import BizSecurityFilter from '@/views/components/sys/audit/security-filter.vue';
import BizSecurityTable from '@/views/components/sys/audit/security-table.vue';
import BizRequestFilter from '@/views/components/sys/audit/request-filter.vue';
import BizRequestTable from '@/views/components/sys/audit/request-table.vue';

const activeTab = ref('security');
const securityTableRef = ref();
const requestTableRef = ref();

type TimeFilter = { userId?: string; range?: [string, string] | null };
type SecurityFilter = TimeFilter & { action?: string; result?: string };
type RequestFilter = TimeFilter & { method?: string; path?: string };

const onSecuritySearch = (filter: SecurityFilter) => {
  securityTableRef.value.filter(filter);
};

const onRequestSearch = (filter: RequestFilter) => {
  requestTableRef.value.filter(filter);
};
</script>

<style lang="scss" scoped>

</style>

<route>
  {
    "name":"sys-audit",
    "meta": {
      "permission": "audit_read"
    }
  }
</route>
