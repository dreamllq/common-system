<template>
  <PageContainer
    v-if='hasPermission === true && isFullPage === false'
    class='permission-layout'>
    <router-view />
  </PageContainer>
  <div
    v-else-if='hasPermission === true'
    class='permission-layout permission-layout--full'>
    <router-view />
  </div>
  <forbidden v-else />
</template>

<script setup lang='ts'>
import { computed, watch, ref } from 'vue';
import { useRoute } from 'vue-router';
import { PageContainer } from '@/components/ui';
import { pageMeta } from '@/configs/page-meta';
import { checkPermission } from '@/services/permission';
import Forbidden from './forbidden.vue';

const route = useRoute();
const hasPermission = ref(true);

watch(
  () => route.meta,
  meta => {
    hasPermission.value = typeof meta.permission !== 'string' || checkPermission(meta.permission) === true;
  },
  { immediate: true }
);

const isFullPage = computed(() => pageMeta(route.name).layout === 'full');
</script>

<style lang='scss' scoped>
.permission-layout {
  min-height: 100%;
}

.permission-layout--full {
  height: 100%;
}
</style>
