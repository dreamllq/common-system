<template>
  <PageActions>
    <el-button
      v-if='can("users_create")'
      type='primary'
      @click='onCreate'>
      创建用户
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
        <QueryField label='用户名'>
          <el-input
            v-model='filters.username'
            placeholder='请输入用户名'
            clearable />
        </QueryField>
        <QueryField label='状态'>
          <el-select
            v-model='filters.isActive'
            placeholder='全部'
            clearable>
            <el-option
              label='正常'
              value='true' />
            <el-option
              label='已停用'
              value='false' />
          </el-select>
        </QueryField>
      </QueryFilter>
    </template>
    <el-table :data='pagination.list.value'>
      <el-table-column
        label='用户'
        min-width='220'>
        <template #default='{ row }'>
          <div class='user-cell'>
            <span class='user-cell__name'>{{ row.nickName || row.username || '-' }}</span>
            <span class='user-cell__account ui-text-mono'>
              {{ row.username || '-' }}
              <StatusTag
                v-if='row.isSuper === true'
                tone='info'
                label='超级管理员' />
            </span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label='类型'>
        <template #default='{ row }'>
          <StatusTag :tone='row.kind === "staff" ? "brand" : "neutral"'>
            {{ row.kind === 'staff' ? '员工' : '客户' }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column
        label='部门'
        min-width='140'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ row.dept?.name || '-' }}
        </template>
      </el-table-column>
      <el-table-column
        label='角色'
        min-width='160'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ roleNames(row) }}
        </template>
      </el-table-column>
      <el-table-column
        label='可登录系统'
        min-width='160'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ systemNames(row) }}
        </template>
      </el-table-column>
      <el-table-column label='状态'>
        <template #default='{ row }'>
          <StatusTag :tone='statusTone(row)'>
            {{ statusLabel(row) }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column
        label='手机号'
        min-width='130'>
        <template #default='{ row }'>
          <span class='ui-text-mono'>{{ row.mobile || '-' }}</span>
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
        width='180'
        fixed='right'>
        <template #default='{ row }'>
          <RowActions
            v-if='row.isSuper !== true'
            :row='row'
            :actions='rowActions' />
        </template>
      </el-table-column>
    </el-table>
  </ListPanel>
  <user-dialog
    ref='userDialog'
    @saved='pagination.load' />
  <reset-password-dialog ref='resetDialog' />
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
  StatusTag,
  confirmAction,
  useListQuery,
  usePagination,
  type RowAction
} from '@/components/ui';
import { UsersService, type User } from '@/services/api';
import { formatDateTime } from '@/services/format';
import { checkPermission } from '@/services/permission';
import UserDialog from '@/views/components/sys/users/user-dialog.vue';
import ResetPasswordDialog from '@/views/components/sys/users/reset-password-dialog.vue';

type UserRow = Record<string, any> & User;

const route = useRoute();
const can = (key: string) => checkPermission(key);
const { state: filters, applyFromRoute, sync } = useListQuery({ username: '', isActive: '' });

const pagination = usePagination<UserRow>(async query => {
  const res = await UsersService.paginate({
    query: { ...query, username: filters.username, ...(filters.isActive ? { isActive: filters.isActive } : {}) }
  });
  return { list: (res.data?.data.list ?? []) as UserRow[], total: res.data?.data.count ?? 0 };
});

const userDialog = ref<InstanceType<typeof UserDialog>>();
const resetDialog = ref<InstanceType<typeof ResetPasswordDialog>>();

const statusTone = (row: UserRow): 'success' | 'warning' | 'danger' =>
  row.isActive === false ? 'danger' : row.mustChangePassword === true ? 'warning' : 'success';
const statusLabel = (row: UserRow): string =>
  row.isActive === false ? '已停用' : row.mustChangePassword === true ? '待改密' : '正常';
const names = (list: Array<{ name?: string }> | undefined) => (list?.length ? list.map(item => item.name).join('、') : '-');
const roleNames = (row: UserRow) => (row.isSuper === true ? '全部权限' : names(row.roles));
const systemNames = (row: UserRow) => names(row.systems);

const rowActions: RowAction<UserRow>[] = [
  { label: '编辑', hidden: !can('users_update'), onClick: row => onEdit(row) },
  { label: '重置密码', hidden: !can('users_update'), onClick: row => onResetPassword(row) },
  { label: '删除', type: 'danger', hidden: !can('users_delete'), onClick: row => onDelete(row) }
];

const onSearch = async () => {
  await sync();
  await pagination.search();
};

const onReset = async () => {
  filters.username = '';
  filters.isActive = '';
  await onSearch();
};

const onCreate = () => userDialog.value?.create();
const onEdit = (row: UserRow) => userDialog.value?.edit(row.id);

const onResetPassword = (row: UserRow) => resetDialog.value?.open(row);

const onDelete = async (row: UserRow) => {
  try {
    await confirmAction({
      title: '删除用户',
      message: `删除后「${row.username || row.nickName || '该用户'}」立即失去所有已登录的会话，且无法恢复。确认删除吗？`,
      danger: true,
      confirmText: '删除'
    });
  } catch {
    return;
  }
  await UsersService.remove({ path: { id: row.id } });
  ElMessage.success('已删除');
  pagination.load();
};

watch(() => route.query, () => {
  if (applyFromRoute()) {
    pagination.search();
  }
});

pagination.load();
</script>

<style lang='scss' scoped>
.user-cell {
  display: flex;
  flex-direction: column;
  line-height: var(--line-height-tight);
}

.user-cell__name {
  color: var(--color-text);
}

.user-cell__account {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-1);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>

<route>
  {
    "name": "sys-users",
    "meta": {
      "permission": "users_read"
    }
  }
</route>
