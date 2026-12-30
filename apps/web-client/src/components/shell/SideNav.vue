<template>
  <el-menu
    class='side-nav'
    :class='{ "is-collapsed": collapsed }'
    :collapse='collapsed'
    :collapse-transition='false'
    :default-active='active'
    :router='false'
    @select='onSelect'>
    <template v-for='item in items' :key='item.key'>
      <el-sub-menu v-if='item.children && item.children.length > 0' :index='item.key'>
        <template #title>
          <el-icon v-if='iconOf(item)'>
            <component :is='iconOf(item)!' />
          </el-icon>
          <span>{{ titleOf(item) }}</span>
        </template>
        <el-menu-item
          v-for='child in item.children'
          :key='child.key'
          :index='child.key'>
          {{ titleOf(child) }}
        </el-menu-item>
      </el-sub-menu>
      <el-menu-item
        v-else
        :index='item.key'>
        <el-icon v-if='iconOf(item)'>
          <component :is='iconOf(item)!' />
        </el-icon>
        <template #title>
          {{ titleOf(item) }}
        </template>
      </el-menu-item>
    </template>
  </el-menu>
</template>

<script setup lang='ts'>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import type { MenuItemConfig } from '@/configs/menu-configs/types';
import { iconOf, pageMeta } from '@/configs/page-meta';

const props = defineProps<{ items: MenuItemConfig[]; active: string; collapsed: boolean }>();
const emit = defineEmits<{ select: [] }>();
const router = useRouter();

const titleOf = (item: MenuItemConfig): string => item.label || pageMeta(item.key).title;

const items = computed(() => props.items);

const onSelect = async (key: string) => {
  await router.push({ name: key });
  emit('select');
};
</script>

<style lang='scss' scoped>
.side-nav {
  --el-menu-bg-color: transparent;
  --el-menu-text-color: var(--color-sidebar-text-muted);
  --el-menu-hover-bg-color: var(--color-sidebar-hover);
  --el-menu-hover-text-color: var(--color-sidebar-text);
  --el-menu-active-color: var(--color-neutral-0);
  --el-menu-item-height: 40px;
  --el-menu-sub-item-height: 36px;
  --el-menu-base-level-padding: 14px;
  --el-menu-level-padding: 30px;
  --el-menu-icon-width: 22px;
  border-right: 0;

  &:not(.el-menu--collapse) {
    width: 100%;
  }

  :deep(.el-sub-menu__title),
  :deep(.el-menu-item) {
    margin: 2px 10px;
    border-radius: var(--radius-md);
    gap: 10px;
    font-weight: var(--font-weight-medium);
    letter-spacing: 0.01em;

    &:hover {
      background: var(--color-sidebar-hover);
    }

    .el-icon {
      font-size: 18px;
      color: inherit;
    }
  }

  :deep(.el-menu-item.is-active) {
    background: var(--color-sidebar-active);
    color: var(--color-neutral-0);
    box-shadow: var(--shadow-sm);

    .el-icon {
      color: inherit;
    }
  }

  :deep(.el-sub-menu.is-active > .el-sub-menu__title) {
    color: var(--color-sidebar-text);
  }

  &.is-collapsed {
    --el-menu-base-level-padding: 0px;

    :deep(.el-sub-menu__title),
    :deep(.el-menu-item) {
      margin: 4px 8px;
      padding-right: 0;
      padding-left: 0;
      justify-content: center;
    }

    :deep(.el-sub-menu__title:hover),
    :deep(.el-menu-item:hover) {
      background: var(--color-sidebar-hover);
    }

    :deep(.el-icon) {
      margin-right: 0;
    }
  }
}

.side-nav-popper {
  --el-menu-bg-color: var(--color-bg-surface-raised);
  --el-menu-text-color: var(--color-text-secondary);
  --el-menu-hover-bg-color: var(--color-bg-hover);
  --el-menu-hover-text-color: var(--color-text);
  --el-menu-active-color: var(--color-primary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}
</style>
