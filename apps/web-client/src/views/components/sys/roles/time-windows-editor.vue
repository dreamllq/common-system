<template>
  <div class='time-windows'>
    <div
      v-for='(window, index) in windows'
      :key='index'
      class='time-window'>
      <div class='time-window__row'>
        <el-checkbox-group v-model='window.days'>
          <el-checkbox
            v-for='day in WEEKDAYS'
            :key='day.value'
            :value='day.value'>
            {{ day.label }}
          </el-checkbox>
        </el-checkbox-group>
        <el-button
          link
          type='danger'
          class='time-window__remove'
          @click='remove(index)'>
          删除
        </el-button>
      </div>
      <div class='time-window__row'>
        <el-time-select
          v-model='window.from'
          start='00:00'
          end='23:55'
          step='00:05'
          placeholder='开始' />
        <span class='time-window__separator'>至</span>
        <el-time-select
          v-model='window.to'
          start='00:00'
          end='23:55'
          step='00:05'
          placeholder='结束' />
      </div>
    </div>
    <el-button
      class='time-windows__add'
      @click='add'>
      添加时段
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { cloneDeep } from 'lodash';
import { WEEKDAYS, type TimeWindow } from '@/services/authz-model';

const props = defineProps<{ modelValue: TimeWindow[] }>();
const emit = defineEmits<{ 'update:modelValue': [value: TimeWindow[]] }>();

const windows = ref<TimeWindow[]>(cloneDeep(props.modelValue ?? []));

watch(
  () => props.modelValue,
  value => {
    windows.value = cloneDeep(value ?? []);
  }
);

const changed = () => emit('update:modelValue', cloneDeep(windows.value));

const add = () => {
  windows.value.push({ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' });
  changed();
};

const remove = (index: number) => {
  windows.value.splice(index, 1);
  changed();
};
</script>

<style lang='scss' scoped>
.time-windows {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  width: 100%;
}

.time-window {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-sunken);
}

.time-window__row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.time-window__row .el-checkbox-group {
  flex: 1;
  min-width: 0;
}

.time-window__remove {
  margin-left: auto;
}

.time-window__separator {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.time-windows__add {
  align-self: flex-start;
  border-style: dashed;
}
</style>
