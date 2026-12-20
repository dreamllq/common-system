<template>
  <el-card>
    <template #header>
      <span>账号绑定</span>
    </template>
    <biz-identity-table :base-path='basePath' />
  </el-card>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import BizIdentityTable from '@/views/components/account/identity-table.vue';
import { callbackNotice } from '@/services/third-party';

const route = useRoute();
const basePath = import.meta.env.BASE_URL;

onMounted(() => {
  const notice = callbackNotice(route.query as Record<string, unknown>);
  if (notice) {
    if (notice.type === 'success') {
      ElMessage.success(notice.text);
    } else {
      ElMessage.error(notice.text);
    }
  }
});
</script>

<style lang="scss" scoped>
</style>

<route>
  {
    "name":"account"
  }
</route>
