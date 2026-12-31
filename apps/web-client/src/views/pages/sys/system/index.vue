<template>
  <PageActions>
    <el-button
      v-if='can("system_write")'
      type='primary'
      @click='onCreate'>
      接入系统
    </el-button>
  </PageActions>
  <ListPanel
    :loading='loading'
    :pagination='false'>
    <el-table :data='systems'>
      <el-table-column
        label='系统'
        min-width='220'>
        <template #default='{ row }'>
          <div class='system-cell'>
            <span class='system-cell__name'>
              {{ row.name }}
              <StatusTag
                v-if='row.builtin === true'
                tone='neutral'
                label='内置' />
            </span>
            <span class='ui-text-mono system-cell__code'>{{ row.code }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label='类型'>
        <template #default='{ row }'>
          <StatusTag :tone='row.builtin === true ? "neutral" : "brand"'>
            {{ kindLabel(row.kind) }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column label='状态'>
        <template #default='{ row }'>
          <StatusTag :tone='row.isActive === false ? "danger" : "success"'>
            {{ row.isActive === false ? '已停用' : '启用' }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column
        label='描述'
        min-width='240'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ row.desc || '-' }}
        </template>
      </el-table-column>
      <el-table-column
        label='操作'
        width='120'
        fixed='right'>
        <template #default='{ row }'>
          <RowActions
            :row='row'
            :actions='actionsFor(row)' />
        </template>
      </el-table-column>
    </el-table>
  </ListPanel>
  <system-dialog
    ref='systemDialog'
    @saved='refresh' />
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { ElMessage } from 'element-plus';
import { ListPanel, PageActions, RowActions, StatusTag, confirmAction, type RowAction } from '@/components/ui';
import { AuthzService, type IamSystem } from '@/services/api';
import { checkPermission } from '@/services/permission';
import SystemDialog from '@/views/components/sys/system/system-dialog.vue';

const KIND_LABELS: Record<string, string> = { console: '控制台', client: '客户端', external: '外部系统' };
const kindLabel = (kind: string): string => KIND_LABELS[kind] ?? kind;
const can = (key: string) => checkPermission(key);

const systems = ref<IamSystem[]>([]);
const loading = ref(false);
const systemDialog = ref<InstanceType<typeof SystemDialog>>();

const refresh = async () => {
  loading.value = true;
  try {
    systems.value = ((await AuthzService.listSystems()).data?.data ?? []) as IamSystem[];
  } finally {
    loading.value = false;
  }
};

const onCreate = () => systemDialog.value?.create();

const actionsFor = (row: IamSystem): RowAction<IamSystem>[] => [
  { label: '编辑', hidden: !can('system_write'), onClick: item => systemDialog.value?.edit(item.id) },
  {
    label: '删除',
    type: 'danger',
    hidden: !can('system_delete') || row.builtin === true,
    onClick: async item => {
      try {
        await confirmAction({
          title: '删除系统',
          message: `删除后「${item.name}」不再出现在可登录系统里；仍有角色或账号属于它时不能删除。确认删除吗？`,
          danger: true,
          confirmText: '删除'
        });
      } catch {
        return;
      }
      await AuthzService.removeSystem({ path: { id: item.id } });
      ElMessage.success('已删除');
      refresh();
    }
  }
];

refresh();
</script>

<style lang="scss" scoped>
.system-cell {
  display: flex;
  flex-direction: column;
  line-height: var(--line-height-tight);
}

.system-cell__name {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-text);
}

.system-cell__code {
  margin-top: var(--space-1);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>

<route>
  {
    "name":"sys-system",
    "meta": {
      "permission":"system_read"
    }
  }
</route>
