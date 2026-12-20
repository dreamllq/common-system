<template>
  <el-tree
    ref='treeRef'
    :data='data'
    node-key='id'
    highlight-current
    default-expand-all
    :expand-on-click-node='false'
    @current-change='onCurrentChange'>
    <template #default='{ data: node }'>
      <span :class='["department-node", { "is-disabled": node.isActive === false }]'>
        {{ node.name }}
        <el-tag
          size='small'
          type='info'
          round>
          {{ node.memberCount ?? 0 }}人
        </el-tag>
      </span>
    </template>
  </el-tree>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Department, DepartmentService } from '@/services/api';

const emit = defineEmits(['current-change']);

const data = ref<Department[]>([]);
const treeRef = ref();

onMounted(() => {
  refresh();
});

const onCurrentChange = (node: Department) => {
  emit('current-change', node);
};

const refresh = async () => {
  const res = await DepartmentService.getTree();
  data.value = res.data?.data ?? [];
};

defineExpose({ refresh, setCurrentKey: (key: string) => treeRef.value?.setCurrentKey(key) });
</script>

<style scoped>
.department-node {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  padding-right: 8px;
}

.department-node.is-disabled {
  color: var(--el-text-color-placeholder);
}
</style>
