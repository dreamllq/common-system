<template>
  <div class='table-toolbar'>
    <div class='table-toolbar__left'>
      <slot />
    </div>
    <div
      v-if='$slots.actions'
      class='table-toolbar__actions'>
      <slot name='actions' />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.table-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.table-toolbar__left,
.table-toolbar__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
</style>
