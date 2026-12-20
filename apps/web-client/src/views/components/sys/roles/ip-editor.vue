<template>
  <div class='ip-editor'>
    <el-input
      v-model='allow'
      type='textarea'
      :rows='2'
      placeholder='允许的地址或网段，每行一个，例如 10.0.0.0/8；留空表示不限制' />
    <el-input
      v-model='deny'
      type='textarea'
      :rows='2'
      placeholder='禁止的地址或网段，每行一个；优先于允许列表' />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { linesToNetworks, networksToLines, type IpCondition } from '@/services/authz-model';

const props = defineProps<{ modelValue: IpCondition }>();
const emit = defineEmits<{ 'update:modelValue': [value: IpCondition] }>();

const allow = computed({
  get: () => networksToLines(props.modelValue?.allow),
  set: (value: string) => emit('update:modelValue', { ...props.modelValue, allow: linesToNetworks(value) })
});

const deny = computed({
  get: () => networksToLines(props.modelValue?.deny),
  set: (value: string) => emit('update:modelValue', { ...props.modelValue, deny: linesToNetworks(value) })
});
</script>

<style lang="scss" scoped>
.ip-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
</style>
