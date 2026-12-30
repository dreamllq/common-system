<template>
  <el-menu
    class='sub-tabs'
    mode='horizontal'
    :default-active='menuIndex'
    :ellipsis='false'
    @select='onSelect'>
    <template v-for='item in menuList' :key='item.key'>
      <el-sub-menu
        v-if='item.children && item.children.length > 0'
        :index='item.key'>
        <template #title>
          {{ item.label }}
        </template>
        <el-menu-item
          v-for='child in item.children'
          :key='child.key'
          :index='child.key'>
          {{ child.label }}
        </el-menu-item>
      </el-sub-menu>
      <el-menu-item
        v-else
        :index='item.key'>
        {{ item.label }}
      </el-menu-item>
    </template>
  </el-menu>
</template>

<script setup lang='ts'>
import { useRouter } from 'vue-router';
import type { MenuItemConfig } from '@/configs/menu-configs/types';

defineProps<{ menuList: MenuItemConfig[]; menuIndex: string | null; routeData?: () => unknown }>();
const router = useRouter();

const onSelect = (key: string) => router.push({ name: key });
</script>

<style lang='scss' scoped>
.sub-tabs {
  --el-menu-horizontal-height: 44px;
  --el-menu-bg-color: transparent;
  --el-menu-text-color: var(--color-text-secondary);
  --el-menu-hover-text-color: var(--color-text);
  --el-menu-active-color: var(--color-primary);
  --el-menu-hover-bg-color: transparent;
  border-bottom: 0;
  font-weight: var(--font-weight-medium);

  :deep(.el-menu-item),
  :deep(.el-sub-menu__title) {
    font-size: var(--font-size-sm);
    border-bottom-width: 2px;
  }
}
</style>
