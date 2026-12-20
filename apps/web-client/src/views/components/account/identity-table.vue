<template>
  <div>
    <div class='actions'>
      <el-button
        v-for='item in enabled'
        :key='item.provider'
        type='primary'
        plain
        @click='onBind(item)'>
        绑定 {{ providerLabel(item.provider) }}
      </el-button>
    </div>
    <el-alert
      v-if='enabled.length === 0'
      type='info'
      show-icon
      :closible='false'
      title='管理员还没有启用任何第三方登录' />
    <el-table
      v-if='identities.length > 0'
      :data='identities'
      style='margin-top: 16px;'>
      <el-table-column label='平台'>
        <template #default='{row}'>
          {{ providerLabel(row.provider) }}
        </template>
      </el-table-column>
      <el-table-column
        prop='account'
        label='第三方账号' />
      <el-table-column label='昵称'>
        <template #default='{row}'>
          {{ row.nickname || '-' }}
        </template>
      </el-table-column>
      <el-table-column
        prop='createDate'
        label='绑定时间' />
      <el-table-column label='操作'>
        <template #default='{row}'>
          <el-button
            link
            type='danger'
            @click='onUnbind(row)'>
            解绑
          </el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty
      v-else-if='enabled.length > 0'
      description='还没有绑定第三方账号' />
  </div>
</template>

<script setup lang="ts">
import { onBeforeMount, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { AuthService } from '@/services/api';
import { enabledProviders, type EnabledProvider, type MyIdentity, myIdentities, providerLabel, redirectTo, sortedProviders } from '@/services/third-party';


const props = defineProps<{ basePath: string }>();
const route = useRoute();

const identities = ref<MyIdentity[]>([]);
const enabled = ref<EnabledProvider[]>([]);

const refresh = async () => {
  identities.value = myIdentities((await AuthService.myIdentities()).data?.data ?? []);
  enabled.value = sortedProviders(enabledProviders((await AuthService.identityProviders()).data?.data ?? []));
};

onBeforeMount(refresh);

const onBind = async (item: EnabledProvider) => {
  const started = await AuthService.identityBindUrl({ path: { provider: item.provider }, query: { returnTo: `${props.basePath.replace(/\/?$/, '/')}account` } });
  const url = started.data?.data?.url;
  if (url) {
    redirectTo(url);
  }
};

const onUnbind = async (row: MyIdentity) => {
  await ElMessageBox.confirm(`解绑后将不能用这个${providerLabel(row.provider)}账号登录，确认解绑吗？`, '解绑', { type: 'warning' });
  await AuthService.unbindIdentity({ path: { id: row.id } });
  ElMessage.success('已解绑');
  await refresh();
};

void route;
defineExpose({ refresh });
</script>

<style lang="scss" scoped>
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
