<template>
  <slot />
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router';
import { useProvideBiViewSettingStore } from './store/index';

const props = defineProps({
  view: {
    type: Boolean,
    default: false
  }
});

const route = useRoute();
useProvideBiViewSettingStore({
  viewMateId: route.query.id as string,
  view: props.view 
});
</script>

<style scoped>

</style>