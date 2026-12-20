<template>
  <div class='scope-fields'>
    <el-select
      v-model='dept'
      style='width: 100%;'>
      <el-option
        v-for='option in options'
        :key='option.value'
        :value='option.value'
        :label='option.label' />
    </el-select>
    <biz-dept-select
      v-if='dept === "custom"'
      v-model='deptIds'
      multiple />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import BizDeptSelect from '@/views/components/sys/department/dept-select.vue';
import { DEPT_SCOPES, type DataScope } from '@/services/authz-model';
import { checkPermission } from '@/services/permission';

const props = defineProps<{ modelValue: DataScope }>();
const emit = defineEmits<{ 'update:modelValue': [value: DataScope] }>();

const options = DEPT_SCOPES.filter(option => option.value !== 'custom' || checkPermission('department_read'));

const dept = computed({
  get: () => props.modelValue?.dept ?? 'all',
  set: (value: DataScope['dept']) =>
    emit('update:modelValue', value === 'custom' ? { dept: 'custom', deptIds: [] } : { dept: value })
});

const deptIds = computed({
  get: () => props.modelValue?.deptIds ?? [],
  set: (value: string[]) => emit('update:modelValue', { dept: 'custom', deptIds: value })
});
</script>

<style lang="scss" scoped>
.scope-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
</style>
