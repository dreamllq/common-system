<template>
  <form-grid :model='form' @search='onSearch'>
    <form-grid-item label='账号' prop='userId'>
      <template #default>
        <el-input v-model='form.userId' placeholder='账号 id' clearable />
      </template>
    </form-grid-item>
    <form-grid-item label='方法' prop='method'>
      <template #default>
        <el-select
          v-model='form.method'
          placeholder='全部方法'
          clearable
          style='width: 100%'>
          <el-option
            v-for='method in METHODS'
            :key='method'
            :label='method'
            :value='method' />
        </el-select>
      </template>
    </form-grid-item>
    <form-grid-item label='路径' prop='path'>
      <template #default>
        <el-input v-model='form.path' placeholder='路径关键字' clearable />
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
import { reactive } from 'vue';
import { FormGrid, FormGridItem } from 'lc-vue-form-filter';
import { cloneDeep } from 'lodash';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const form = reactive({
  userId: '',
  method: '',
  path: '',
  range: null as [string, string] | null
});

const emit = defineEmits(['search']);

const onSearch = () => {
  emit('search', cloneDeep(form));
};
</script>

<style lang="scss" scoped>

</style>
