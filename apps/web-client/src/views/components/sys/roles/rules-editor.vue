<template>
  <div class='rules-editor'>
    <biz-rule-dialog ref='dialog' :permissions='permissions' />
    <el-table
      :data='modelValue'
      size='small'
      empty-text='没有单独规则，所有权限都按角色级的条件和数据范围执行'>
      <el-table-column label='权限'>
        <template #default='{row}'>
          {{ nameOf(row.resourceKey) }}
          <span class='key'>{{ row.resourceKey }}</span>
        </template>
      </el-table-column>
      <el-table-column label='访问条件'>
        <template #default='{row}'>
          {{ describeGrant(row, { conditions: roleConditions, scope: roleScope }).conditions }}
        </template>
      </el-table-column>
      <el-table-column label='数据范围'>
        <template #default='{row}'>
          {{ describeGrant(row, { conditions: roleConditions, scope: roleScope }).scope }}
        </template>
      </el-table-column>
      <el-table-column
        label='操作'
        width='120'>
        <template #default='{row, $index}'>
          <el-button
            link
            type='primary'
            @click='onEdit(row, $index)'>
            编辑
          </el-button>
          <el-button
            link
            type='danger'
            @click='onRemove($index)'>
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-button
      style='margin-top: 8px;'
      :disabled='available.length === 0'
      @click='onAdd'>
      添加规则
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Resource } from '@/services/api';
import { describeGrant, type Conditions, type DataScope, type GrantRule } from '@/services/authz-model';
import BizRuleDialog from './rule-dialog.vue';

const props = defineProps<{
  modelValue: GrantRule[];
  permissions: Resource[];
  roleConditions?: Conditions | null;
  roleScope?: DataScope | null;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: GrantRule[]] }>();

const dialog = ref();

const available = computed(() =>
  props.permissions.filter(permission => !props.modelValue.some(rule => rule.resourceKey === permission.key))
);

const nameOf = (key: string): string => props.permissions.find(permission => permission.key === key)?.name ?? key;


const taken = (except?: string) => props.modelValue.map(rule => rule.resourceKey).filter(key => key !== except);

const onAdd = async () => {
  try {
    const rule = await dialog.value.open({ taken: taken() });
    emit('update:modelValue', [...props.modelValue, rule]);
  } catch {
    return;
  }
};

const onEdit = async (row: GrantRule, index: number) => {
  try {
    const rule = await dialog.value.open({ rule: row, taken: taken(row.resourceKey) });
    const rules = [...props.modelValue];
    rules[index] = rule;
    emit('update:modelValue', rules);
  } catch {
    return;
  }
};

const onRemove = (index: number) => {
  const rules = [...props.modelValue];
  rules.splice(index, 1);
  emit('update:modelValue', rules);
};
</script>

<style lang="scss" scoped>
.key {
  margin-left: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
