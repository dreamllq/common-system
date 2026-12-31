<template>
  <PanelCard>
    <el-form
      inline
      label-position='right'
      class='explain-form'
      @submit.prevent='onExplain'>
      <el-form-item label='账号'>
        <biz-user-select
          v-model='userId'
          class='explain-form__field' />
      </el-form-item>
      <el-form-item label='权限'>
        <el-select
          v-model='permission'
          filterable
          placeholder='请选择权限'
          class='explain-form__field explain-form__field--wide'>
          <el-option
            v-for='item in resources'
            :key='item.key'
            :value='item.key'
            :label='optionLabel(item)' />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button
          type='primary'
          :disabled='!userId || !permission'
          :loading='loading'
          @click='onExplain'>
          诊断
        </el-button>
      </el-form-item>
    </el-form>
  </PanelCard>
  <biz-explain-result :explanation='explanation' />
</template>

<script setup lang="ts">
import { onBeforeMount, ref } from 'vue';
import { PanelCard } from '@/components/ui';
import { AuthzService, type AuthzExplanationResult, type Resource, ResourcesService } from '@/services/api';
import BizUserSelect from '@/views/components/sys/users/user-select.vue';
import BizExplainResult from '@/views/components/sys/authz/explain-result.vue';

const userId = ref<string>();
const permission = ref('');
const resources = ref<Resource[]>([]);
const explanation = ref<AuthzExplanationResult | null>(null);
const loading = ref(false);

const optionLabel = (item: Resource): string => `${item.name}（${item.key}）`;

onBeforeMount(async () => {
  const res = await ResourcesService.getAll();
  resources.value = res.data?.data ?? [];
});

const onExplain = async () => {
  loading.value = true;
  try {
    const res = await AuthzService.explainPermission({ query: { permission: permission.value, userId: userId.value } });
    explanation.value = res.data?.data ?? null;
  } finally {
    loading.value = false;
  }
};
</script>

<style lang="scss" scoped>
.explain-form {
  :deep(.el-form-item) {
    margin: 0;
  }
}

.explain-form__field {
  width: 280px;
}

.explain-form__field--wide {
  width: 360px;
}
</style>

<route>
  {
    "name":"sys-authz-explain",
    "meta": {
      "permission":"audit_read"
    }
  }
</route>
