<template>
  <div>
    <el-table :data='providers'>
      <el-table-column label='平台'>
        <template #default='{row}'>
          {{ providerLabel(row.provider) }}
        </template>
      </el-table-column>
      <el-table-column label='登录按钮名称'>
        <template #default='{row}'>
          {{ row.name }}
        </template>
      </el-table-column>
      <el-table-column label='状态'>
        <template #default='{row}'>
          <el-tag :type='row.enabled ? "success" : "info"'>
            {{ row.enabled ? '已启用' : '已停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label='自动注册'>
        <template #default='{row}'>
          <el-tag :type='row.autoRegister ? "warning" : "info"'>
            {{ row.autoRegister ? '自动注册' : '不自动注册' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label='AppID / ClientID'>
        <template #default='{row}'>
          {{ row.clientId || '-' }}
        </template>
      </el-table-column>
      <el-table-column label='回调地址'>
        <template #default='{row}'>
          {{ row.redirectUri }}
        </template>
      </el-table-column>
      <el-table-column label='操作'>
        <template #default='{row}'>
          <el-button
            link
            type='primary'
            @click='onEdit(row)'>
            配置
          </el-button>
        </template>
      </el-table-column>
    </el-table>
    <biz-edit-dialog
      v-if='current'
      ref='dialogRef'
      :provider='current' />
  </div>
</template>

<script setup lang="ts">
import { onBeforeMount, ref } from 'vue';
import { AuthzService } from '@/services/api';
import { providerLabel, providerViews, sortedProviders, type ProviderView } from '@/services/third-party';
import BizEditDialog from './edit-dialog.vue';


const providers = ref<ProviderView[]>([]);
const dialogRef = ref<InstanceType<typeof BizEditDialog>>();
const current = ref<ProviderView>();

const refresh = async () => {
  providers.value = sortedProviders(providerViews((await AuthzService.identityProviderList()).data?.data ?? [])) as ProviderView[];
};

onBeforeMount(refresh);

const onEdit = async (row: ProviderView) => {
  try {
    current.value = row;
    await dialogRef.value?.open();
  } catch {
    return;
  }
  await refresh();
};

defineExpose({ refresh });
</script>
