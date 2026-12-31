<template>
  <section class='page'>
    <header
      class='page__header'
      :class='{ "page__header--bare": bare }'>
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
        id='page-actions'
        class='page__actions' />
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
  /** Shown under the title only when a page passes it; the registry description is for search and breadcrumbs. */
  description?: string;
}>();

const route = useRoute();
const meta = computed(() => pageMeta(route.name));
const heading = computed(() => props.title ?? meta.value.title);
const summary = computed(() => props.description ?? (meta.value.explain ? meta.value.description : '') ?? '');
const bare = computed(() => !summary.value);
</script>

<style lang="scss" scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--layout-block-gap);
  width: 100%;
  min-height: 100%;
  container-type: inline-size;
}

.page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 32px;
}

.page__header--bare {
  min-height: 0;
}

.page__heading {
  min-width: 0;
}

.page__title {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  letter-spacing: -0.01em;
  line-height: 32px;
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

.page__actions:not(:has(*)) {
  display: none;
}

.page__body {
  display: flex;
  flex-direction: column;
  gap: var(--layout-block-gap);
}
</style>
