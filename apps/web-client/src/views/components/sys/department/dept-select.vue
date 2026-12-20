<template>
  <el-tree-select
    v-if='ready'
    style='width: 100%;'
    :model-value='props.modelValue === null || props.modelValue === undefined ? undefined : props.modelValue'
    :data='data'
    :props='propsConfig'
    :disabled='props.disabled'
    :multiple='props.multiple'
    filterable
    clearable
    check-strictly
    default-expand-all
    placeholder='请选择部门'
    @update:model-value='onUpdateModelValue' />
</template>

<script setup lang="ts">
import { ref, onMounted, withDefaults } from 'vue';
import { Department, DepartmentService } from '@/services/api';

const props = withDefaults(
  defineProps<{
    modelValue?: string | string[] | null;
    disabled?: boolean;
    multiple?: boolean;
  }>(),
  { modelValue: null, disabled: false, multiple: false }
);
const emit = defineEmits<{ 'update:modelValue': [value: string | string[] | null] }>();

const data = ref<Department[]>([]);
const ready = ref(false);

const propsConfig = {
  value: 'id',
  label: 'name',
  children: 'children'
};

onMounted(async () => {
  const res = await DepartmentService.getTree();
  data.value = res.data?.data ?? [];
  ready.value = true;
});

const onUpdateModelValue = (value?: string | string[]) => {
  if (Array.isArray(value)) {
    emit('update:modelValue', value);
    return;
  }
  emit('update:modelValue', value || null);
};
</script>
