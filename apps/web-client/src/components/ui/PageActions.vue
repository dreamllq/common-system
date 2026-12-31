<template>
  <Teleport
    to='#page-actions'
    defer>
    <div class='page-actions'>
      <slot />
    </div>
  </Teleport>
</template>

<style lang='scss' scoped>
.page-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
</style>
