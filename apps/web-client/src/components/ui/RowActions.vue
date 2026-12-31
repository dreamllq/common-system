<template>
  <div class='row-actions'>
    <el-button
      v-for='action in shown'
      :key='action.label'
      link
      :type='action.type ?? "primary"'
      :disabled='action.disabled === true'
      @click='action.onClick(row)'>
      {{ action.label }}
    </el-button>
    <el-dropdown
      v-if='more.length > 0'
      trigger='click'
      @command='run'>
      <el-button
        link
        type='primary'
        class='row-actions__more'>
        更多
        <el-icon class='el-icon--right'>
          <ArrowDown />
        </el-icon>
      </el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item
            v-for='action in more'
            :key='action.label'
            :command='action'
            :disabled='action.disabled === true'>
            <span :class='{ "ui-text-danger": action.type === "danger" }'>{{ action.label }}</span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </div>
</template>

<script setup lang='ts' generic='T extends Record<string, any>'>
import { computed } from 'vue';
import { ArrowDown } from '@element-plus/icons-vue';

export interface RowAction<T> {
  label: string;
  type?: 'primary' | 'danger';
  hidden?: boolean;
  disabled?: boolean;
  onClick: (row: T) => void;
}

const props = withDefaults(defineProps<{ row: T; actions: RowAction<T>[]; max?: number }>(), { max: 3 });

const visible = computed(() => props.actions.filter(action => action.hidden !== true));
const shown = computed(() => visible.value.slice(0, props.max));
const more = computed(() => visible.value.slice(props.max));
const run = (action: RowAction<T>) => action.onClick(props.row);
</script>

<style lang='scss' scoped>
.row-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-3);
  white-space: nowrap;

  .el-button + .el-button {
    margin-left: 0;
  }
}
</style>
