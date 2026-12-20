<template>
  <el-container direction='vertical'>
    <el-aside>
      <div class='intro'>
        为本系统接入第三方登录：填好第三方平台分配的 AppID 与 AppSecret 后启用，登录页就会出现对应的按钮。密钥保存后不再显示。
      </div>
    </el-aside>
    <el-container style='margin-top: 16px;'>
      <el-main style='padding: 0'>
        <biz-table ref='bizTableRef' />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import BizTable from '@/views/components/sys/identity-provider/table.vue';

const bizTableRef = ref();
</script>

<style lang="scss" scoped>
.intro {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.6;
}
</style>

<route>
  {
    "name":"sys-identity-provider",
    "meta": {
      "permission":"identity_read"
    }
  }
</route>
