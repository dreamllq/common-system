<template>
  <el-tree
    ref='treeRef'
    class='department-tree'
    :data='data'
    node-key='id'
    highlight-current
    default-expand-all
    :expand-on-click-node='false'
    :filter-node-method='filterNode'
    @current-change='onCurrentChange'>
    <template #default='{ data: node }'>
      <span :class='["department-node", { "is-disabled": node.isActive === false }]'>
        <span class='ui-truncate'>{{ node.name }}</span>
        <span class='department-node__count'>{{ node.memberCount ?? 0 }}人</span>
      </span>
    </template>
  </el-tree>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { Department, DepartmentService } from '@/services/api';

const props = defineProps<{ keyword?: string }>();
const emit = defineEmits(['current-change']);

const data = ref<Department[]>([]);
const treeRef = ref();

onMounted(() => {
  refresh();
});

watch(
  () => props.keyword,
  value => treeRef.value?.filter(value ?? '')
);

const filterNode = (value: string, node: { data: Department }) => !value || node.data.name.includes(value);

const onCurrentChange = (node: Department) => {
  emit('current-change', node);
};

const refresh = async () => {
  const res = await DepartmentService.getTree();
  data.value = res.data?.data ?? [];
};

defineExpose({ refresh, setCurrentKey: (key: string) => treeRef.value?.setCurrentKey(key) });
</script>

<style scoped lang='scss'>
.department-tree {
  padding: var(--space-2);
}

.department-node {
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--space-2);
  padding-right: var(--space-2);
  font-size: var(--font-size-sm);
}

.department-node.is-disabled {
  color: var(--color-text-disabled);
}

.department-node__count {
  margin-left: auto;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
