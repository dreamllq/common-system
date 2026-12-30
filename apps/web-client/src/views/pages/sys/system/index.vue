<template>
  <el-container direction='vertical'>
    <el-aside>
      <el-button type='primary' @click='onAdd'>
        登记外部系统
      </el-button>
    </el-aside>
    <el-container>
      <el-main style='padding: 0'>
        <el-table :data='systems'>
          <el-table-column
            prop='code'
            label='系统代码' />
          <el-table-column
            prop='name'
            label='系统名称' />
          <el-table-column label='类型'>
            <template #default='{row}'>
              <StatusTag :tone='row.builtin === true ? "neutral" : "brand"'>
                {{ kindLabel(row.kind) }}
              </StatusTag>
            </template>
          </el-table-column>
          <el-table-column label='状态'>
            <template #default='{row}'>
              <StatusTag :tone='row.isActive === false ? "danger" : "success"'>
                {{ row.isActive === false ? '已停用' : '启用' }}
              </StatusTag>
            </template>
          </el-table-column>
          <el-table-column
            prop='desc'
            label='描述' />
          <el-table-column label='操作'>
            <template #default='{row}'>
              <el-button
                link
                type='primary'
                @click='onEdit(row)'>
                编辑
              </el-button>
              <el-button
                v-if='row.builtin !== true'
                link
                type='danger'
                @click='onDelete(row)'>
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-main>
    </el-container>
  </el-container>
  <biz-add-dialog ref='bizAdd' />
  <biz-edit-dialog ref='bizEdit' />
</template>

<script setup lang="ts">
import { StatusTag } from '@/components/ui';
import { onBeforeMount, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { IamSystem, AuthzService } from '@/services/api';
import BizAddDialog from '@/views/components/sys/system/add-dialog.vue';
import BizEditDialog from '@/views/components/sys/system/edit-dialog.vue';

const KIND_LABELS: Record<string, string> = { console: '控制台', client: '客户端', external: '外部系统' };
const kindLabel = (kind: string): string => KIND_LABELS[kind] ?? kind;

const systems = ref<IamSystem[]>([]);
const bizAdd = ref();
const bizEdit = ref();

const refresh = async () => {
  systems.value = (await AuthzService.listSystems()).data?.data ?? [];
};

onBeforeMount(refresh);

const onAdd = async () => {
  try {
    await bizAdd.value.create();
  } catch {
    return;
  }
  await refresh();
};

const onEdit = async (row: IamSystem) => {
  try {
    await bizEdit.value.edit({ id: row.id });
  } catch {
    return;
  }
  await refresh();
};

const onDelete = async (row: IamSystem) => {
  await ElMessageBox.confirm(`确认删除系统「${row.name}」吗？仍有角色或账号属于它时不能删除。`, '删除', { type: 'warning' });
  await AuthzService.removeSystem({ path: { id: row.id } });
  ElMessage.success('删除成功');
  await refresh();
};
</script>

<style lang="scss" scoped>
</style>

<route>
  {
    "name":"sys-system",
    "meta": {
      "permission":"system_read"
    }
  }
</route>
