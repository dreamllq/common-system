<template>
  <section class='filter-bar ui-card'>
    <div class='filter-bar__fields'>
      <slot />
    </div>
    <div
      v-if='$slots.actions'
      class='filter-bar__actions'>
      <slot name='actions' />
    </div>
  </section>
</template>

<style lang="scss" scoped>
.filter-bar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-5);
}

.filter-bar__fields {
  flex: 1;
  min-width: 0;
}

.filter-bar__actions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
</style>
