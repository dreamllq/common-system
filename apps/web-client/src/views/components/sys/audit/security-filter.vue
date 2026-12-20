<template>
  <form-grid :model='form' @search='onSearch'>
    <form-grid-item label='账号' prop='userId'>
      <template #default>
        <el-input v-model='form.userId' placeholder='账号 id' clearable />
      </template>
    </form-grid-item>
    <form-grid-item label='事件' prop='action'>
      <template #default>
        <el-select
          v-model='form.action'
          placeholder='全部事件'
          clearable
          style='width: 100%'>
          <el-option
            v-for='item in catalog'
            :key='item.action'
            :label='item.label'
            :value='item.action' />
        </el-select>
      </template>
    </form-grid-item>
    <form-grid-item label='结果' prop='result'>
      <template #default>
        <el-select
          v-model='form.result'
          placeholder='全部结果'
          clearable
          style='width: 100%'>
          <el-option
            v-for='(label, result) in RESULT_LABELS'
            :key='result'
            :label='label'
            :value='result' />
        </el-select>
      </template>
    </form-grid-item>
    <form-grid-item label='时间' prop='range'>
      <template #default>
        <el-date-picker
          v-model='form.range'
          type='datetimerange'
          value-format='YYYY-MM-DDTHH:mm:ss[Z]'
          start-placeholder='开始时间'
          end-placeholder='结束时间'
          clearable
          style='width: 100%' />
      </template>
    </form-grid-item>
  </form-grid>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { FormGrid, FormGridItem } from 'lc-vue-form-filter';
import { cloneDeep } from 'lodash';
import { AuditService } from '@/services/api';
import { RESULT_LABELS } from './format';

const form = reactive({
  userId: '',
  action: '',
  result: '',
  range: null as [string, string] | null
});
const catalog = ref<{ action: string; label: string }[]>([]);

const emit = defineEmits(['search']);

onMounted(async () => {
  const res = await AuditService.securityActionCatalog();
  catalog.value = res.data?.data ?? [];
});

const onSearch = () => {
  emit('search', cloneDeep(form));
};
</script>

<style lang="scss" scoped>

</style>
