<template>
  <div class='query-filter'>
    <el-form
      label-position='right'
      @submit.prevent='onSearch'
      @keyup.enter='onSearch'>
      <div class='query-filter__fields'>
        <slot />
        <div class='query-filter__actions'>
          <el-button @click='onReset'>
            重置
          </el-button>
          <el-button
            type='primary'
            @click='onSearch'>
            查询
          </el-button>
          <el-button
            v-if='fields.length > collapsedCount'
            link
            type='primary'
            @click='collapsed = !collapsed'>
            {{ collapsed ? '展开' : '收起' }}
            <el-icon>
              <ArrowDown v-if='collapsed' />
              <ArrowUp v-else />
            </el-icon>
          </el-button>
        </div>
      </div>
    </el-form>
  </div>
</template>

<script setup lang='ts'>
import { provide, ref } from 'vue';
import { ArrowDown, ArrowUp } from '@element-plus/icons-vue';
import { queryFilterKey } from './query-filter-context';

const props = withDefaults(defineProps<{ collapsedCount?: number }>(), { collapsedCount: 3 });
const emit = defineEmits<{ search: []; reset: [] }>();

const collapsed = ref(true);
const fields = ref<symbol[]>([]);

provide(queryFilterKey, {
  collapsed,
  collapsedCount: () => props.collapsedCount,
  fields
});

const onSearch = () => emit('search');
const onReset = () => emit('reset');
</script>

<style lang='scss' scoped>
.query-filter {
  container-type: inline-size;
  padding: var(--space-4) var(--layout-card-padding);
}

.query-filter__fields {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--layout-filter-columns), 1fr));
  gap: var(--space-3) var(--space-4);
  align-items: center;
}

.query-filter__actions {
  display: flex;
  grid-column: -2 / -1;
  justify-self: end;
  gap: var(--space-2);

  .el-button + .el-button {
    margin-left: 0;
  }
}

:deep(.el-form-item) {
  margin: 0;
}

:deep(.el-form-item.is-hidden) {
  display: none;
}

:deep(.el-form-item__label) {
  padding-right: var(--space-2);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  white-space: nowrap;
}

:deep(.el-form-item__content) {
  flex: 1;
  min-width: 0;
}

:deep(.el-input),
:deep(.el-select),
:deep(.el-date-editor),
:deep(.el-cascader),
:deep(.el-tree-select) {
  width: 100%;
}

@container (max-width: 900px) {
  .query-filter__actions {
    grid-column: 1 / -1;
  }
}
</style>
