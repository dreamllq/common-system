<template>
  <PanelCard v-if='explanation'>
    <el-alert
      :type='explanation.allowed ? "success" : "error"'
      :closable='false'
      show-icon
      :title='explanation.allowed ? "当前放行" : "当前拒绝"'
      :description='summary' />
    <el-table
      :data='explanation.roles'
      class='explain-result__table'>
      <el-table-column label='角色'>
        <template #default='{ row }'>
          {{ row.roleName }}
        </template>
      </el-table-column>
      <el-table-column label='是否授予'>
        <template #default='{ row }'>
          <StatusTag :tone='row.granted ? "success" : "neutral"'>
            {{ row.granted ? '授予' : '未授予' }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column label='当前'>
        <template #default='{ row }'>
          <StatusTag :tone='!row.granted ? "neutral" : row.allowed ? "success" : "danger"'>
            {{ !row.granted ? '不相关' : row.allowed ? '放行' : '拦下' }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column
        label='生效的访问条件'
        min-width='220'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ row.granted ? describeConditions(row.conditions as Conditions | null) : '-' }}
        </template>
      </el-table-column>
      <el-table-column
        label='未通过的条件'
        min-width='260'>
        <template #default='{ row }'>
          <template v-if='row.failures.length > 0'>
            <div
              v-for='failure in row.failures'
              :key='failure.dimension'
              class='explain-result__failure'>
              {{ DIMENSION_LABELS[failure.dimension as keyof typeof DIMENSION_LABELS] ?? failure.dimension }}：{{ failure.reason }}
            </div>
          </template>
          <template v-else>
            -
          </template>
        </template>
      </el-table-column>
      <el-table-column
        label='数据范围'
        min-width='160'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ describeScope(row.scope as DataScope | null) }}
        </template>
      </el-table-column>
    </el-table>
  </PanelCard>
  <PanelCard v-else>
    <el-empty
      :image-size='96'
      description='选择账号和权限后点击「诊断」，这里会逐个角色解释为什么放行或拒绝。' />
  </PanelCard>
</template>

<script setup lang='ts'>
import { computed } from 'vue';
import { PanelCard, StatusTag } from '@/components/ui';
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

<style lang='scss' scoped>
.explain-result__table {
  margin-top: var(--space-4);
}

.explain-result__failure {
  line-height: var(--line-height-loose);
}
</style>
