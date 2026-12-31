<template>
  <PageActions>
    <el-button
      v-if='can("resources_create")'
      type='primary'
      @click='onCreate'>
      创建权限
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
        <QueryField label='权限名称'>
          <el-input
            v-model='filters.name'
            placeholder='请输入权限名称'
            clearable />
        </QueryField>
      </QueryFilter>
    </template>
    <el-table :data='pagination.list.value'>
      <el-table-column
        label='权限'
        min-width='220'>
        <template #default='{ row }'>
          <div class='resource-cell'>
            <span class='resource-cell__name'>{{ row.name }}</span>
            <span class='ui-text-mono resource-cell__key'>{{ row.key }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label='模块'>
        <template #default='{ row }'>
          {{ row.module || '-' }}
        </template>
      </el-table-column>
      <el-table-column label='来源'>
        <template #default='{ row }'>
          <StatusTag :tone='isDeclared(row) ? "brand" : "neutral"'>
            {{ isDeclared(row) ? '代码声明' : '手工添加' }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column
        label='说明'
        min-width='260'
        show-overflow-tooltip>
        <template #default='{ row }'>
          {{ row.desc || '-' }}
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
            :actions='actionsFor(row)' />
        </template>
      </el-table-column>
    </el-table>
  </ListPanel>
  <resource-dialog
    ref='resourceDialog'
    @saved='pagination.load' />
</template>

<script setup lang='ts'>
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ListPanel, PageActions, QueryField, QueryFilter, RowActions, StatusTag, confirmAction, useListQuery, usePagination, type RowAction } from '@/components/ui';
import { ResourcesService, type Resource } from '@/services/api';
import { formatDateTime } from '@/services/format';
import { checkPermission } from '@/services/permission';
import ResourceDialog from '@/views/components/sys/resources/resource-dialog.vue';

type ResourceRow = Record<string, any> & Resource;

const route = useRoute();
const can = (key: string) => checkPermission(key);
const { state: filters, applyFromRoute, sync } = useListQuery({ name: '' });

const pagination = usePagination<ResourceRow>(async query => {
  const res = await ResourcesService.paginate({ query: { ...query, name: filters.name } });
  return { list: (res.data?.data.list ?? []) as ResourceRow[], total: res.data?.data.count ?? 0 };
});

const resourceDialog = ref<InstanceType<typeof ResourceDialog>>();

const isDeclared = (row: ResourceRow): boolean => row.source === 'code';

const actionsFor = (row: ResourceRow): RowAction<ResourceRow>[] => [
  { label: '编辑', hidden: !can('resources_update'), onClick: item => resourceDialog.value?.edit(item.id) },
  {
    label: '删除',
    type: 'danger',
    hidden: !can('resources_delete') || isDeclared(row),
    onClick: async item => {
      try {
        await confirmAction({
          title: '删除权限',
          message: `删除「${item.name}」后，引用了 ${item.key} 的角色会失去这项权限，且无法恢复。确认删除吗？`,
          danger: true,
          confirmText: '删除'
        });
      } catch {
        return;
      }
      await ResourcesService.remove({ path: { id: item.id } });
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

const onCreate = () => resourceDialog.value?.create();

watch(() => route.query, () => {
  if (applyFromRoute()) {
    pagination.search();
  }
});

pagination.load();
</script>

<style lang='scss' scoped>
.resource-cell {
  display: flex;
  flex-direction: column;
  line-height: var(--line-height-tight);
}

.resource-cell__name {
  color: var(--color-text);
}

.resource-cell__key {
  margin-top: var(--space-1);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>

<route>
  {
    "name":"sys-resources",
    "meta": {
      "permission":"resources_read"
    }
  }
</route>
