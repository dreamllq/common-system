<template>
  <section class='page'>
    <header class='page__header'>
      <div class='page__heading'>
        <h1 class='page__title'>
          {{ heading }}
        </h1>
        <p
          v-if='summary'
          class='page__description'>
          {{ summary }}
        </p>
      </div>
      <div
        v-if='$slots.actions'
        class='page__actions'>
        <slot name='actions' />
      </div>
    </header>
    <div class='page__body'>
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { pageMeta } from '@/configs/page-meta';

const props = defineProps<{
  title?: string;
  description?: string;
}>();

const route = useRoute();
const meta = computed(() => pageMeta(route.name));
const heading = computed(() => props.title ?? meta.value.title);
const summary = computed(() => props.description ?? meta.value.description);
</script>

<style lang="scss" scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  max-width: var(--layout-content-max);
  margin: 0 auto;
}

.page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 40px;
}

.page__heading {
  min-width: 0;
}

.page__title {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  letter-spacing: -0.01em;
}

.page__description {
  margin-top: var(--space-1);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-loose);
}

.page__actions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.page__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
</style>
