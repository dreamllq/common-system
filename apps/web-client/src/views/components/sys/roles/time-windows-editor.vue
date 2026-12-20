<template>
  <div class='time-windows'>
    <div
      v-for='(window, index) in windows'
      :key='index'
      class='time-window'>
      <el-checkbox-group v-model='window.days'>
        <el-checkbox
          v-for='day in WEEKDAYS'
          :key='day.value'
          :value='day.value'>
          {{ day.label }}
        </el-checkbox>
      </el-checkbox-group>
      <el-time-select
        v-model='window.from'
        start='00:00'
        end='23:55'
        step='00:05'
        placeholder='开始' />
      <span class='separator'>
        至
      </span>
      <el-time-select
        v-model='window.to'
        start='00:00'
        end='23:55'
        step='00:05'
        placeholder='结束' />
      <el-button
        link
        type='danger'
        @click='remove(index)'>
        删除
      </el-button>
    </div>
    <el-button @click='add'>
      添加时段
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { cloneDeep } from 'lodash';
import { WORKDAYS, WEEKDAYS, type TimeWindow } from '@/services/authz-model';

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
  windows.value.push({ days: [...WORKDAYS], from: '09:00', to: '18:00' });
  changed();
};

const remove = (index: number) => {
  windows.value.splice(index, 1);
  changed();
};
</script>

<style lang="scss" scoped>
.time-window {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  width: 100%;
}

.time-window .el-checkbox-group {
  width: 100%;
}

.separator {
  color: var(--el-text-color-secondary);
}
</style>
