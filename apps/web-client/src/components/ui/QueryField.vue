<template>
  <el-form-item
    :label='label'
    class='query-field'
    :class='{ "is-hidden": hidden, "is-wide": span === 2 }'>
    <slot />
  </el-form-item>
</template>

<script setup lang='ts'>
import { computed, inject, onBeforeUnmount, onMounted } from 'vue';
import { queryFilterKey } from './query-filter-context';

const props = withDefaults(defineProps<{ label?: string; span?: 1 | 2 }>(), { label: '', span: 1 });
const context = inject(queryFilterKey, null);
const id = Symbol('query-field');

const hidden = computed(() => {
  if (!context) return false;
  return context.collapsed.value && context.fields.value.indexOf(id) >= context.collapsedCount();
});

onMounted(() => context?.fields.value.push(id));
onBeforeUnmount(() => {
  if (!context) return;
  context.fields.value = context.fields.value.filter(item => item !== id);
});
</script>

<style lang='scss' scoped>
.query-field.is-wide {
  grid-column: span 2;
}

@container (max-width: 900px) {
  .query-field.is-wide {
    grid-column: auto;
  }
}
</style>
