<template>
  <el-select
    v-if='ready'
    :model-value='props.modelValue === null || props.modelValue === undefined ? undefined : props.modelValue'
    :multiple='props.multiple'
    collapse-tags
    collapse-tags-tooltip
    :max-collapse-tags='2'
    :disabled='props.disabled'
    :clearable='props.clearable'
    :placeholder='placeholder'
    style='width: 100%;'
    @update:model-value='onUpdateModelValue'>
    <el-option
      v-for='system in systems'
      :key='system.id'
      :value='system.code'
      :label='system.name' />
  </el-select>
</template>

<script setup lang="ts">
import { onBeforeMount, ref } from 'vue';
import { IamSystem, AuthzService } from '@/services/api';

const props = withDefaults(
  defineProps<{
    modelValue?: string | string[] | null;
    multiple?: boolean;
    disabled?: boolean;
    clearable?: boolean;
    placeholder?: string;
  }>(),
  { modelValue: null, multiple: false, disabled: false, clearable: false, placeholder: '请选择系统' }
);
const emit = defineEmits<{ 'update:modelValue': [value: string | string[] | null] }>();

const systems = ref<IamSystem[]>([]);
const ready = ref(false);
const placeholder = props.placeholder;

onBeforeMount(async () => {
  const res = await AuthzService.listSystems();
  systems.value = res.data?.data ?? [];
  ready.value = true;
});

const onUpdateModelValue = (value: string | string[] | undefined) => {
  if (props.multiple) {
    emit('update:modelValue', Array.isArray(value) ? value : []);
    return;
  }
  emit('update:modelValue', value || null);
};
</script>
