<template>
  <div ref='columnLayoutRef' class='column-layout' :style='style'>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useColumnLayoutHook } from './hook';
import { useElementSize } from '@vueuse/core';

const emits = defineEmits(['resize']);
const { column } = useColumnLayoutHook()!;
const style = computed(() => ({ minWidth: `${301 * (column.value.length + 1)}px` }));

const columnLayoutRef = ref();
const { width, height } = useElementSize(columnLayoutRef);

watch(width, () => {
  emits('resize', { width: width.value });
});
</script>

<style scoped>

</style>