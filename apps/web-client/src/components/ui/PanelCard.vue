<template>
  <section
    class='panel ui-card'
    :class='{ "panel--flush": flush }'>
    <header
      v-if='title || $slots.title || $slots.actions'
      class='panel__header'>
      <slot name='title'>
        <div class='panel__heading'>
          <h2 class='panel__title'>
            {{ title }}
          </h2>
          <p
            v-if='description'
            class='panel__description'>
            {{ description }}
          </p>
        </div>
      </slot>
      <div
        v-if='$slots.actions'
        class='panel__actions'>
        <slot name='actions' />
      </div>
    </header>
    <div class='panel__body'>
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  title?: string;
  description?: string;
  /** Removes the inner padding for tables and trees that bring their own. */
  flush?: boolean;
}>();
</script>

<style lang="scss" scoped>
.panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 56px;
  padding: var(--space-3) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.panel__heading {
  min-width: 0;
}

.panel__title {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-semibold);
}

.panel__description {
  margin-top: 2px;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.panel__actions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.panel__body {
  padding: var(--space-5);
}

.panel--flush .panel__body {
  padding: 0;
}
</style>
