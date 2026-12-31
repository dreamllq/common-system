<template>
  <PageActions>
    <el-button
      v-if='can("roles_create")'
      type='primary'
      @click='onCreate'>
      创建角色
    </el-button>
  </PageActions>
  <ListPanel
    :loading='pagination.loading.value'
    :page-no='pagination.pageNo.value'
    :page-size='pagination.pageSize.value'
    :total='pagination.total.value'
    @size-change='pagination.onSizeChange'
    @current-change='pagination.onCurrentChange'>
    <template #filter>
      <QueryFilter
        @search='onSearch'
        @reset='onReset'>
        <QueryField label='角色名称'>
          <el-input
            v-model='filters.name'
            placeholder='请输入角色名称'
            clearable />
        </QueryField>
      </QueryFilter>
    </template>
    <el-table :data='pagination.list.value'>
      <el-table-column
        label='角色'
        min-width='220'>
        <template #default='{ row }'>
          <div class='role-cell'>
            <span class='role-cell__name'>{{ row.name }}</span>
            <span
              v-if='row.desc'
              class='role-cell__desc ui-truncate'>
              {{ row.desc }}
            </span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label='所属系统'>
        <template #default='{ row }'>
          {{ row.system?.name || '所有系统' }}
        </template>
      </el-table-column>
      <el-table-column
        label='权限数'
        width='90'
        align='right'>
        <template #default='{ row }'>
          <span class='ui-text-mono'>{{ row.resources?.length ?? 0 }}</span>
        </template>
      </el-table-column>
      <el-table-column
        label='数据范围'
        min-width='140'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ describeScope(row.scope as DataScope | null | undefined) }}
        </template>
      </el-table-column>
      <el-table-column
        label='访问条件'
        min-width='200'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ describeConditions(row.conditions as Conditions | null | undefined) }}
        </template>
      </el-table-column>
      <el-table-column
        label='创建时间'
        min-width='160'>
        <template #default='{ row }'>
          <span class='ui-text-mono'>{{ formatDateTime(row.createDate) }}</span>
        </template>
      </el-table-column>
      <el-table-column
        label='操作'
        width='120'
        fixed='right'>
        <template #default='{ row }'>
          <RowActions
            :row='row'
            :actions='rowActions' />
        </template>
      </el-table-column>
    </el-table>
  </ListPanel>
  <role-dialog
    ref='roleDialog'
    @saved='pagination.load' />
</template>

<script setup lang='ts'>
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  ListPanel,
  PageActions,
  QueryField,
  QueryFilter,
  RowActions,
  confirmAction,
  useListQuery,
  usePagination,
  type RowAction
} from '@/components/ui';
import { RolesService, type Role } from '@/services/api';
import { describeConditions, describeScope, type Conditions, type DataScope } from '@/services/authz-model';
import { formatDateTime } from '@/services/format';
import { checkPermission } from '@/services/permission';
import RoleDialog from '@/views/components/sys/roles/role-dialog.vue';

type RoleRow = Record<string, any> & Role;

const route = useRoute();
const can = (key: string) => checkPermission(key);
const { state: filters, applyFromRoute, sync } = useListQuery({ name: '' });

const pagination = usePagination<RoleRow>(async query => {
  const res = await RolesService.paginate({ query: { ...query, name: filters.name } });
  return { list: (res.data?.data.list ?? []) as RoleRow[], total: res.data?.data.count ?? 0 };
});

const roleDialog = ref<InstanceType<typeof RoleDialog>>();

const rowActions: RowAction<RoleRow>[] = [
  { label: '编辑', hidden: !can('roles_update'), onClick: row => roleDialog.value?.edit(row.id) },
  {
    label: '删除',
    type: 'danger',
    hidden: !can('roles_delete'),
    onClick: async row => {
      try {
        await confirmAction({
          title: '删除角色',
          message: `删除后，拥有「${row.name}」的账号立即失去这个角色带来的全部权限，且无法恢复。确认删除吗？`,
          danger: true,
          confirmText: '删除'
        });
      } catch {
        return;
      }
      await RolesService.remove({ path: { id: row.id } });
      ElMessage.success('已删除');
      pagination.load();
    }
  }
];

const onSearch = async () => {
  await sync();
  await pagination.search();
};

const onReset = async () => {
  filters.name = '';
  await onSearch();
};

const onCreate = () => roleDialog.value?.create();

watch(() => route.query, () => {
  if (applyFromRoute()) {
    pagination.search();
  }
});

pagination.load();
</script>

<style lang='scss' scoped>
.role-cell {
  display: flex;
  flex-direction: column;
  line-height: var(--line-height-tight);
}

.role-cell__name {
  color: var(--color-text);
}

.role-cell__desc {
  max-width: 100%;
  margin-top: var(--space-1);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>

<route>
  {
    "name": "sys-role",
    "meta": {
      "permission": "roles_read"
    }
  }
</route>
