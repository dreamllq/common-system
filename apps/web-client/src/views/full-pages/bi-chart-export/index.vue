<template>
  <bi-view-setting-root view>
    <bi-view-setting-wrapper ref='wrapperRef'>
      <el-container direction='vertical'>
        <el-main style='padding: 0;'>
          <bi-view-setting-dashboard ref='dashboardRef' @ready='onReady' />
        </el-main>
      </el-container>
    </bi-view-setting-wrapper>
  </bi-view-setting-root>
  <div v-if='ready' id='bi-view-ready' />
</template>

<script setup lang="ts">
import BiViewSettingRoot from '@/views/components/bi/view/setting/root.vue';
import BiViewSettingWrapper from '@/views/components/bi/view/setting/wrapper.vue';
import BiViewSettingDashboard from '@/views/components/bi/view/setting/dashboard/index.vue';
import { ref } from 'vue';

const ready = ref(false);

const onReady = () => {
  ready.value = true;
};
</script>

<style scoped lang="scss">
</style>