<template>
  <ListPanel
    :loading='loading'
    :pagination='false'>
    <el-table :data='providers'>
      <el-table-column label='平台'>
        <template #default='{ row }'>
          <span class='provider-name'>{{ providerLabel(row.provider) }}</span>
        </template>
      </el-table-column>
      <el-table-column label='登录按钮名称'>
        <template #default='{ row }'>
          {{ row.name }}
        </template>
      </el-table-column>
      <el-table-column label='状态'>
        <template #default='{ row }'>
          <StatusTag :tone='row.enabled ? "success" : "neutral"'>
            {{ row.enabled ? '已启用' : '已停用' }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column label='自动注册'>
        <template #default='{ row }'>
          <StatusTag :tone='row.autoRegister ? "warning" : "neutral"'>
            {{ row.autoRegister ? '自动注册' : '不自动注册' }}
          </StatusTag>
        </template>
      </el-table-column>
      <el-table-column label='AppID / ClientID'>
        <template #default='{ row }'>
          <span class='ui-text-mono'>{{ row.clientId || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column
        label='回调地址'
        min-width='260'
        show-overflow-tooltip>
        <template #default='{ row }'>
          <span class='ui-text-mono'>{{ row.redirectUri }}</span>
        </template>
      </el-table-column>
      <el-table-column
        label='操作'
        width='100'
        fixed='right'>
        <template #default='{ row }'>
          <RowActions
            v-if='can("identity_write")'
            :row='row'
            :actions='rowActions' />
        </template>
      </el-table-column>
    </el-table>
  </ListPanel>
  <provider-dialog
    ref='providerDialog'
    @saved='refresh' />
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { ListPanel, RowActions, StatusTag, type RowAction } from '@/components/ui';
import { AuthzService } from '@/services/api';
import { providerLabel, providerViews, sortedProviders, type ProviderView } from '@/services/third-party';
import { checkPermission } from '@/services/permission';
import ProviderDialog from '@/views/components/sys/identity-provider/provider-dialog.vue';

const can = (key: string) => checkPermission(key);
const providers = ref<ProviderView[]>([]);
const loading = ref(false);
const providerDialog = ref<InstanceType<typeof ProviderDialog>>();

const refresh = async () => {
  loading.value = true;
  try {
    providers.value = sortedProviders(providerViews((await AuthzService.identityProviderList()).data?.data ?? [])) as ProviderView[];
  } finally {
    loading.value = false;
  }
};

const rowActions: RowAction<ProviderView>[] = [{ label: '配置', onClick: row => providerDialog.value?.open(row) }];

refresh();
</script>

<style lang="scss" scoped>
.provider-name {
  color: var(--color-text);
  font-weight: var(--font-weight-medium);
}
</style>

<route>
  {
    "name":"sys-identity-provider",
    "meta": {
      "permission":"identity_read"
    }
  }
</route>
