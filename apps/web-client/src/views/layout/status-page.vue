<template>
  <div class='status-page'>
    <p class='status-page__code'>
      {{ code }}
    </p>
    <h2 class='status-page__title'>
      {{ title }}
    </h2>
    <p class='status-page__text'>
      {{ text }}
    </p>
    <el-button
      type='primary'
      @click='goHome'>
      返回首页
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';

defineProps<{ code: string; title: string; text: string }>();

const router = useRouter();

const goHome = () => router.push({ name: 'welcome' });
</script>

<style lang="scss" scoped>
.status-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  min-height: 60vh;
  text-align: center;
}

.status-page__code {
  font-size: 72px;
  font-weight: var(--font-weight-semibold);
  line-height: 1;
  letter-spacing: -0.04em;
  color: var(--color-primary-soft);
  -webkit-text-stroke: 1px var(--color-primary);
}

.status-page__title {
  font-size: var(--font-size-xl);
}

.status-page__text {
  max-width: 420px;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
</style>
