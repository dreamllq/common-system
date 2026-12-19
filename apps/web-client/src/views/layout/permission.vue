<template>
  <div class='permission-layout'>
    <router-view v-if='hasPermission === true' />
    <forbidden v-else />
  </div>
</template>

<script>
import { checkPermission } from '@/services/permission';
import Forbidden from './forbidden.vue';
export default {
  components: { Forbidden },
  data() {
    return { hasPermission: true };
  },
  watch: {
    $route: {
      handler() {
        let { permission } = this.$route.meta;
        if (typeof permission === 'string') {
          this.hasPermission = checkPermission(permission);
        }
      },
      deep: true,
      immediate: true
    }
  }
};
</script>

<style lang="scss" scoped>
.permission-layout {
  height: 100%;
}
</style>
