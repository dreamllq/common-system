<template>
  <div
    ref='gridLayoutRef'
    class='grid-layout'
    @mousedown='drag'
    @mouseup='drop'
    @mousemove='updateDraggingItem'>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core';
import { useBiViewSettingStore } from '../store';
import { onBeforeUnmount, onMounted, ref } from 'vue';

const { containerWidth, updateDraggingItem, drag, drop, cols: storeCols, rowHeight: storeRowHeight, layout } = useBiViewSettingStore()!;
const gridLayoutRef = ref<HTMLElement>();

const props = defineProps({
  cols: {
    type: Number,
    default: 12
  },
  rowHeight: {
    type: Number,
    default: 50
  }
});

onMounted(() => {
  storeCols.value = props.cols;
  storeRowHeight.value = props.rowHeight;
});

onBeforeUnmount(() => {
  layout.value = [];
});

useResizeObserver(gridLayoutRef, (entries) => {
  const entry = entries[0];
  const { width } = entry.contentRect;
  containerWidth.value = width;
});
</script>

<style scoped lang="scss">
.grid-layout{
  width: 100%;
  height: 100%;
  position: relative;
  overflow-x: hidden;
}
</style>