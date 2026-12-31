<template>
  <section
    class='form-section'
    :class='[`form-section--${columns}`, { "form-section--divided": divided }]'>
    <header
      v-if='title'
      class='form-section__header'>
      <h3 class='form-section__title'>
        {{ title }}
      </h3>
      <p
        v-if='description'
        class='form-section__description'>
        {{ description }}
      </p>
    </header>
    <div class='form-section__body'>
      <slot />
    </div>
  </section>
</template>

<script setup lang='ts'>
withDefaults(defineProps<{ title?: string; description?: string; columns?: 1 | 2; divided?: boolean }>(), {
  title: '',
  description: '',
  columns: 1,
  divided: false
});
</script>

<style lang='scss' scoped>
.form-section {
  container-type: inline-size;
}

.form-section--divided {
  padding-top: var(--space-4);
  margin-top: var(--space-4);
  border-top: 1px solid var(--color-border);
}

.form-section__header {
  margin-bottom: var(--space-4);
}

.form-section__title {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-semibold);
}

.form-section__description {
  margin-top: var(--space-1);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-loose);
}

.form-section__body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0 var(--space-4);
}

.form-section--2 .form-section__body {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.form-section__body > :deep(.el-form-item) {
  min-width: 0;
  margin-bottom: var(--layout-block-gap);
}

.form-section__body > :deep(.el-form-item:last-child) {
  margin-bottom: 0;
}

@container (max-width: 520px) {
  .form-section--2 .form-section__body {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
