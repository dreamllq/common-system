<template>
  <span
    class='status-tag'
    :class='`status-tag--${tone}`'>
    <span class='status-tag__dot' />
    <slot>{{ label }}</slot>
  </span>
</template>

<script setup lang="ts">
export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand';

defineProps<{
  tone: StatusTone;
  label?: string;
}>();
</script>

<style lang="scss" scoped>
.status-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
  background: var(--color-bg-sunken);
  color: var(--color-text-secondary);
}

.status-tag__dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  background: currentColor;
}

.status-tag--success {
  background: var(--color-success-bg);
  color: var(--color-success-text);
}

.status-tag--warning {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
}

.status-tag--danger {
  background: var(--color-danger-bg);
  color: var(--color-danger-text);
}

.status-tag--info {
  background: var(--color-info-bg);
  color: var(--color-info-text);
}

.status-tag--brand {
  background: var(--color-primary-soft);
  color: var(--color-primary);
}

.status-tag--neutral {
  background: var(--color-bg-sunken);
  color: var(--color-text-muted);
}
</style>
