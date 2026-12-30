<template>
  <div class='table-page'>
    <auto-pagination
      ref='paginationRef'
      :fetch-data='fetchData'>
      <template #default='{data}'>
        <el-table
          v-loading='loading'
          :data='data'>
          <el-table-column
            prop='nickName'
            label='昵称'
            min-width='140'
            show-overflow-tooltip />
          <el-table-column
            prop='username'
            label='用户名'
            min-width='160'
            show-overflow-tooltip>
            <template #default='{row}'>
              <span class='ui-text-mono'>{{ row.username || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label='类型'>
            <template #default='{row}'>
              <StatusTag :tone='row.kind === "staff" ? "brand" : "neutral"'>
                {{ row.kind === 'staff' ? '员工' : '客户' }}
              </StatusTag>
            </template>
          </el-table-column>
          <el-table-column label='部门'>
            <template #default='{row}'>
              {{ row.dept?.name || '-' }}
            </template>
          </el-table-column>
          <el-table-column label='状态'>
            <template #default='{row}'>
              <StatusTag :tone='statusTone(row)'>
                {{ statusLabel(row) }}
              </StatusTag>
            </template>
          </el-table-column>
          <el-table-column
            prop='mobile'
            label='手机号'
            min-width='130'>
            <template #default='{row}'>
              <span class='ui-text-mono'>{{ row.mobile || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            prop='createDate'
            label='创建时间'
            min-width='150'>
            <template #default='{row}'>
              <span class='ui-text-mono'>{{ formatDateTime(row.createDate) }}</span>
            </template>
          </el-table-column>
          <el-table-column
            label='操作'
            width='200'
            fixed='right'>
            <template #default='{row}'>
              <el-button
                v-if='row.isSuper === false'
                link
                type='primary'
                @click='onEdit(row)'>
                编辑
              </el-button>
              <el-button
                v-if='row.isSuper === false'
                link
                type='primary'
                @click='onResetPassword(row)'>
                重置密码
              </el-button>
              <el-button
                v-if='row.isSuper === false'
                link
                type='danger'
                @click='onDelete(row)'>
                删除
              </el-button>
              <span
                v-if='row.isSuper !== false'
                class='ui-text-muted'>不可操作</span>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </auto-pagination>
    <biz-edit-dialog ref='bizEdit' />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { AutoPagination } from 'lc-vue-auto-pagination';
import { ElMessage, ElMessageBox } from 'element-plus';
import BizEditDialog from './edit-dialog.vue';
import { UsersService } from '@/services/api';
import { meetsPasswordPolicy } from '@/services/password-policy';
import { StatusTag } from '@/components/ui';
import { confirmAction } from '@/components/ui/use-confirm';
import { formatDateTime } from '@/services/format';
import type { StatusTone } from '@/components/ui/StatusTag.vue';

let filterData: Record<string, unknown> = {};
const paginationRef = ref();
const bizEdit = ref<{ edit: (target: { id: string }) => Promise<void> }>();
const loading = ref(false);

const statusTone = (row: Record<string, any>): StatusTone =>
  row.isActive === false ? 'danger' : row.mustChangePassword === true ? 'warning' : 'success';
const statusLabel = (row: Record<string, any>): string =>
  row.isActive === false ? '已停用' : row.mustChangePassword === true ? '待改密' : '正常';

const fetchData = async (option: { pageNo: number; pageSize: number }) => {
  loading.value = true;
  try {
    const res = await UsersService.paginate({
      query: { ...option, username: (filterData.username as string) ?? '' }
    });
    return { list: res.data?.data.list ?? [], total: res.data?.data.count ?? 0 };
  } finally {
    loading.value = false;
  }
};

onMounted(() => refresh());

const onEdit = async ({ id }: { id: string }) => {
  await bizEdit.value.edit({ id });
  refresh();
};

const onDelete = async (row: Record<string, any>) => {
  try {
    await confirmAction({
      title: '删除账号',
      message: `删除后「${row.username || row.nickName || '该用户'}」立即失去所有已登录的会话，且无法恢复。确认删除吗？`,
      danger: true,
      confirmText: '删除'
    });
  } catch {
    return;
  }
  await UsersService.remove({ path: { id: row.id } });
  ElMessage.success('删除成功');
  refresh();
};

const onResetPassword = async (row: Record<string, any>) => {
  let value = '';
  try {
    ({ value } = await ElMessageBox.prompt(
      `重置后「${row.username || '该用户'}」已登录的会话会全部失效，下次登录须先修改密码。请输入新密码：`,
      '重置密码',
      {
        inputType: 'password',
        inputValidator: (text: string) => meetsPasswordPolicy(text ?? '') || '至少 8 位，且包含大写字母、小写字母、数字、符号中的 3 类'
      }
    ));
  } catch {
    return;
  }
  await UsersService.resetPassword({ path: { id: row.id }, body: { password: value } });
  ElMessage.success('密码已重置，该用户下次登录须先修改密码');
};

const refresh = () => paginationRef.value?.refresh();
const filter = (data: Record<string, unknown>) => {
  filterData = data;
  refresh();
};

defineExpose({ refresh, filter });
</script>
