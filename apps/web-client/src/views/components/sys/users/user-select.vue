<template>
  <biz-select
    :placeholder='placeholder'
    :fetch-data='fetchData'
    :model-value='props.modelValue'
    @update:model-value='onUpdateModelValue' />
</template>

<script setup lang="ts">
import { UsersService } from '@/services/api';
import { BizSelect } from 'lc-vue-biz-select';

const props = defineProps<{
  modelValue?: string;
  placeholder?: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: string | undefined] }>();

const placeholder = props.placeholder ?? '请选择账号';

const fetchData = async () => {
  const res = await UsersService.getAll();

  return (res.data?.data ?? []).map(item => ({
    label: `${item.username || item.mobile || item.id}${item.nickName ? `（${item.nickName}）` : ''}`,
    value: item.id
  }));
};

const onUpdateModelValue = (value: string | undefined) => {
  emit('update:modelValue', value);
};
</script>
