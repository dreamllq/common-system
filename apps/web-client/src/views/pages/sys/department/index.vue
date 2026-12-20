<template>
  <el-container class='container'>
    <el-container style='overflow: hidden;'>
      <el-aside
        width='320px'
        class='aside'>
        <biz-department-tree
          ref='treeRef'
          @current-change='onCurrentChange' />
      </el-aside>
      <el-container>
        <el-main style='padding: 0 0 0 24px'>
          <el-button @click='onAdd(null)'>
            创建根部门
          </el-button>
          <el-button
            v-if='current'
            :disabled='current.isActive === false'
            @click='onAdd(current.id)'>
            创建下级部门
          </el-button>
          <el-button
            v-if='current'
            @click='onEdit'>
            编辑
          </el-button>
          <el-button
            v-if='current'
            type='danger'
            @click='onDelete'>
            删除
          </el-button>
          <el-descriptions
            v-if='current'
            :column='1'
            border
            style='margin-top: 16px'>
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
            <el-descriptions-item label='状态'>
              <el-tag :type='current.isActive === false ? "danger" : "success"'>
                {{ current.isActive === false ? '已停用' : '启用' }}
              </el-tag>
            </el-descriptions-item>
          </el-descriptions>
        </el-main>
      </el-container>
    </el-container>
  </el-container>
  <biz-add-dialog ref='bizAdd' />
  <biz-edit-dialog ref='bizEdit' />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import BizDepartmentTree from '@/views/components/sys/department/department-tree.vue';
import BizAddDialog from '@/views/components/sys/department/add-dialog.vue';
import BizEditDialog from '@/views/components/sys/department/edit-dialog.vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Department, DepartmentService } from '@/services/api';

const current = ref<Department | null>(null);
const bizAdd = ref();
const bizEdit = ref();
const treeRef = ref();

const parentName = computed(() => current.value?.parent?.name ?? '根部门');

const reloadCurrent = async () => {
  if (!current.value) {
    return;
  }
  const id = current.value.id;
  current.value = (await DepartmentService.get({ path: { id } })).data?.data ?? null;
  treeRef.value.setCurrentKey(id);
};

const onCurrentChange = (node: Department) => {
  current.value = node;
};

const onAdd = async (parentId: string | null) => {
  try {
    await bizAdd.value.create(parentId);
  } catch {
    return;
  }
  await treeRef.value.refresh();
  await reloadCurrent();
};

const onEdit = async () => {
  try {
    await bizEdit.value.edit({ id: current.value!.id });
  } catch {
    return;
  }
  await treeRef.value.refresh();
  await reloadCurrent();
};

const onDelete = async () => {
  await ElMessageBox.confirm(`确认删除部门「${current.value!.name}」吗？须先移走它的下级部门和成员。`, '删除', { type: 'warning' });
  await DepartmentService.remove({ path: { id: current.value!.id } });
  ElMessage.success('删除成功');
  current.value = null;
  await treeRef.value.refresh();
};
</script>

<style lang="scss" scoped>
.aside {
  overflow: auto;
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
