<template>
  <div
    v-if='explanation'
    class='explain-result'>
    <el-alert
      :type='explanation.allowed ? "success" : "error"'
      :closable='false'
      show-icon
      :title='explanation.allowed ? "当前放行" : "当前拒绝"'
      :description='summary' />
    <el-table
      :data='explanation.roles'
      style='margin-top: 12px;'>
      <el-table-column label='角色'>
        <template #default='{row}'>
          {{ row.roleName }}
        </template>
      </el-table-column>
      <el-table-column label='是否授予'>
        <template #default='{row}'>
          <el-tag :type='row.granted ? "success" : "info"'>
            {{ row.granted ? '授予' : '未授予' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label='当前'>
        <template #default='{row}'>
          <el-tag :type='!row.granted ? "info" : row.allowed ? "success" : "danger"'>
            {{ !row.granted ? '不相关' : row.allowed ? '放行' : '拦下' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label='生效的访问条件'>
        <template #default='{row}'>
          {{ row.granted ? describeConditions(row.conditions as Conditions | null) : '-' }}
        </template>
      </el-table-column>
      <el-table-column label='未通过的条件'>
        <template #default='{row}'>
          <span
            v-for='failure in row.failures'
            :key='failure.dimension'>
            {{ DIMENSION_LABELS[failure.dimension as keyof typeof DIMENSION_LABELS] ?? failure.dimension }}：{{ failure.reason }}
          </span>
          <span v-if='row.failures.length === 0'>-</span>
        </template>
      </el-table-column>
      <el-table-column label='数据范围'>
        <template #default='{row}'>
          {{ describeScope(row.scope as DataScope | null) }}
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang='ts'>
import { computed } from 'vue';
import type { AuthzExplanationResult } from '@/services/api';
import { DIMENSION_LABELS, describeConditions, describeScope, type Conditions, type DataScope } from '@/services/authz-model';

const props = defineProps<{ explanation: AuthzExplanationResult | null }>();

const scopeText = (scope: Record<string, unknown>): string => {
  if (scope.all === true) {
    return '全部数据';
  }
  const parts: string[] = [];
  if (scope.ownDeptAndBelow === true) {
    parts.push('本部门及以下');
  } else if (scope.ownDept === true) {
    parts.push('本部门');
  }
  const deptIds = Array.isArray(scope.deptIds) ? (scope.deptIds as string[]) : [];
  if (deptIds.length > 0) {
    parts.push(`自定义部门 ${deptIds.length} 个`);
  }
  return parts.length > 0 ? parts.join('、') : '仅本人数据';
};

const summary = computed(() => {
  const value = props.explanation;
  if (!value) {
    return '';
  }
  if (value.super) {
    return '超级管理员不受角色约束。';
  }
  const context = `判断依据：来源地址 ${value.context.ip ?? '未知'}，来源系统 ${value.context.system}，时区 ${value.context.timeZone}。`;
  return `${value.allowed ? `放行后的数据范围：${scopeText(value.scope)}。` : '没有任何角色的条件得到满足。'}${context}`;
});
</script>
