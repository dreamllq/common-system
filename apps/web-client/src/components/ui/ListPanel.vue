<template>
  <section class='list-panel ui-card'>
    <div
      v-if='$slots.filter'
      class='list-panel__filter'>
      <slot name='filter' />
    </div>
    <div
      v-if='$slots.toolbar || $slots["toolbar-actions"]'
      class='list-panel__toolbar'>
      <div class='list-panel__toolbar-main'>
        <slot name='toolbar' />
      </div>
      <div
        v-if='$slots["toolbar-actions"]'
        class='list-panel__toolbar-actions'>
        <slot name='toolbar-actions' />
      </div>
    </div>
    <div
      v-loading='loading'
      class='list-panel__body'
      :class='{ "is-padded": padded }'>
      <slot />
    </div>
    <footer
      v-if='pagination'
      class='list-panel__pager'>
      <el-pagination
        :current-page='pageNo'
        :page-size='pageSize'
        :page-sizes='[10, 20, 50, 100]'
        :total='total'
        background
        layout='total, sizes, prev, pager, next, jumper'
        @size-change='onSize'
        @current-change='onCurrent' />
    </footer>
  </section>
</template>

<script setup lang='ts'>
withDefaults(
  defineProps<{
    loading?: boolean;
    pagination?: boolean;
    pageNo?: number;
    pageSize?: number;
    total?: number;
    /** Padding for bodies that are not a table; tables and trees bring their own. */
    padded?: boolean;
  }>(),
  { loading: false, pagination: true, pageNo: 1, pageSize: 20, total: 0, padded: false }
);

const emit = defineEmits<{ sizeChange: [size: number]; currentChange: [page: number] }>();

const onSize = (size: number) => emit('sizeChange', size);
const onCurrent = (page: number) => emit('currentChange', page);
</script>

<style lang='scss' scoped>
.list-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.list-panel__filter {
  border-bottom: 1px solid var(--color-border);
}

.list-panel__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--layout-card-padding);
}

.list-panel__toolbar-main,
.list-panel__toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.list-panel__body {
  min-height: 120px;
}

.list-panel__body.is-padded {
  padding: var(--layout-card-padding);
}

.list-panel__pager {
  display: flex;
  justify-content: flex-end;
  padding: var(--space-3) var(--layout-card-padding);
  border-top: 1px solid var(--color-border);
}
</style>
