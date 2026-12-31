<template>
  <PageActions>
    <el-button
      v-if='can("department_write")'
      type='primary'
      @click='onCreate(null)'>
      创建根部门
    </el-button>
  </PageActions>
  <div class='department-layout'>
    <PanelCard
      title='组织架构'
      class='department-layout__tree'>
      <div class='department-layout__search'>
        <el-input
          v-model='keyword'
          placeholder='搜索部门'
          clearable
          :prefix-icon='Search' />
      </div>
      <biz-department-tree
        ref='treeRef'
        :keyword='keyword'
        @current-change='onCurrentChange' />
    </PanelCard>
    <PanelCard class='department-layout__detail'>
      <template
        v-if='current'
        #title>
        <div class='department-layout__heading'>
          <h2 class='department-layout__name'>
            {{ current.name }}
          </h2>
          <StatusTag :tone='current.isActive === false ? "danger" : "success"'>
            {{ current.isActive === false ? '已停用' : '启用' }}
          </StatusTag>
          <span class='department-layout__meta'>上级：{{ parentName }} · {{ current.memberCount ?? 0 }} 人</span>
        </div>
        <div class='department-layout__actions'>
          <el-button
            v-if='can("department_write") && current.isActive !== false'
            @click='onCreate(current.id)'>
            创建下级部门
          </el-button>
          <el-button
            v-if='can("department_write")'
            @click='onEdit'>
            编辑
          </el-button>
          <el-button
            v-if='can("department_delete")'
            type='danger'
            plain
            @click='onDelete'>
            删除
          </el-button>
        </div>
      </template>
      <el-descriptions
        v-if='current'
        :column='2'
        border>
        <el-descriptions-item label='部门名称'>
          {{ current.name }}
        </el-descriptions-item>
        <el-descriptions-item label='上级部门'>
          {{ parentName }}
        </el-descriptions-item>
        <el-descriptions-item label='成员数'>
          {{ current.memberCount ?? 0 }}
        </el-descriptions-item>
        <el-descriptions-item label='排序'>
          {{ current.sort }}
        </el-descriptions-item>
        <el-descriptions-item label='行政区划代码'>
          {{ current.areaCode || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label='创建时间'>
          {{ formatDateTime(current.createDate) }}
        </el-descriptions-item>
      </el-descriptions>
      <el-empty
        v-else
        description='在左侧选择一个部门，查看和维护它的信息' />
    </PanelCard>
  </div>
  <department-dialog
    ref='departmentDialog'
    @saved='onSaved' />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Search } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { PageActions, PanelCard, StatusTag, confirmAction } from '@/components/ui';
import { Department, DepartmentService } from '@/services/api';
import { formatDateTime } from '@/services/format';
import { checkPermission } from '@/services/permission';
import BizDepartmentTree from '@/views/components/sys/department/department-tree.vue';
import DepartmentDialog from '@/views/components/sys/department/department-dialog.vue';

const can = (key: string) => checkPermission(key);
const current = ref<Department | null>(null);
const keyword = ref('');
const treeRef = ref<InstanceType<typeof BizDepartmentTree>>();
const departmentDialog = ref<InstanceType<typeof DepartmentDialog>>();

const parentName = computed(() => current.value?.parent?.name ?? '根部门');

const onCurrentChange = (node: Department) => {
  current.value = node;
};

const reloadCurrent = async () => {
  if (!current.value) {
    return;
  }
  const id = current.value.id;
  current.value = ((await DepartmentService.get({ path: { id } })).data?.data as Department | undefined) ?? null;
  treeRef.value?.setCurrentKey(id);
};

const onSaved = async (parentId: string | null) => {
  await treeRef.value?.refresh();
  if (current.value) {
    await reloadCurrent();
  } else if (parentId) {
    treeRef.value?.setCurrentKey(parentId);
  }
};

const onCreate = (parentId: string | null) => departmentDialog.value?.create(parentId);
const onEdit = () => current.value && departmentDialog.value?.edit(current.value.id);

const onDelete = async () => {
  if (!current.value) return;
  try {
    await confirmAction({
      title: '删除部门',
      message: `删除后「${current.value.name}」不再是组织结构的一部分，须先移走它的下级部门和成员。确认删除吗？`,
      danger: true,
      confirmText: '删除'
    });
  } catch {
    return;
  }
  const parentId = current.value.parent?.id ?? null;
  await DepartmentService.remove({ path: { id: current.value.id } });
  ElMessage.success('已删除');
  current.value = null;
  await treeRef.value?.refresh();
  if (parentId) {
    treeRef.value?.setCurrentKey(parentId);
  }
};
</script>

<style lang="scss" scoped>
.department-layout {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: var(--layout-block-gap);
  align-items: stretch;
  height: calc(100vh - var(--layout-header-height) - var(--layout-content-padding) * 2 - var(--space-8));
}

.department-layout__tree,
.department-layout__detail {
  min-height: 0;
}

.department-layout__tree :deep(.panel__body),
.department-layout__detail :deep(.panel__body) {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.department-layout__search {
  padding: var(--space-3) var(--space-4) 0;
}

.department-layout__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.department-layout__name {
  font-size: var(--font-size-md);
}

.department-layout__meta {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.department-layout__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);

  .el-button + .el-button {
    margin-left: 0;
  }
}

@container (max-width: 900px) {
  .department-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

<route>
  {
    "name":"sys-department",
    "meta": {
      "permission":"department_read"
    }
  }
</route>
