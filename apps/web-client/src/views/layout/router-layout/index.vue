<template>
  <div class='sub-nav'>
    <div class='sub-nav__bar ui-card'>
      <div class='sub-nav__lead'>
        <slot name='logo' />
      </div>
      <aside-menu
        :menu-list='menuList'
        :menu-index='menuIndex'
        :route-data='routeData' />
      <div class='sub-nav__tools'>
        <slot name='toolbar' />
      </div>
    </div>
    <div class='sub-nav__body'>
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { toRef } from 'vue';
import type { PropType } from 'vue';
import AsideMenu from './menu.vue';
import type { MenuItemConfig } from '@/configs/menu-configs/types';

const props = defineProps({
  menuList: { type: Array as PropType<MenuItemConfig[]>, default: () => [] },
  menuIndex: { type: String as PropType<string | null>, default: null },
  /** Kept for the pages that still pass it; the tabs navigate by route name and need nothing else. */
  routeData: { type: Function as PropType<() => unknown>, default: undefined }
});
const menuList = toRef(props, 'menuList');
const menuIndex = toRef(props, 'menuIndex');
const routeData = toRef(props, 'routeData');
</script>

<style lang="scss" scoped>
.sub-nav {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
}

.sub-nav__bar {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: 0 var(--space-4) 0 var(--space-5);
}

.sub-nav__lead {
  flex: none;
  min-width: 220px;
  padding: var(--space-2) 0;
}

.sub-nav__tools {
  display: flex;
  flex: 1;
  justify-content: flex-end;
  align-items: center;
  gap: var(--space-2);
}

.sub-nav__body {
  min-height: 240px;
}
</style>
