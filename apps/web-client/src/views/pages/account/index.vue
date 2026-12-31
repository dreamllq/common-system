<template>
  <PanelCard
    title='已绑定的第三方账号'
    description='用第三方账号登录本系统前，先在这里绑定；解绑后不能再用它登录。'>
    <template #actions>
      <el-button
        v-for='item in enabled'
        :key='item.provider'
        type='primary'
        plain
        @click='onBind(item)'>
        绑定 {{ providerLabel(item.provider) }}
      </el-button>
    </template>
    <el-alert
      v-if='enabled.length === 0'
      type='info'
      show-icon
      :closable='false'
      title='管理员还没有启用任何第三方登录' />
    <template v-else-if='identities.length > 0'>
      <el-table :data='identities'>
        <el-table-column label='平台'>
          <template #default='{ row }'>
            {{ providerLabel(row.provider) }}
          </template>
        </el-table-column>
        <el-table-column
          prop='account'
          label='第三方账号' />
        <el-table-column label='昵称'>
          <template #default='{ row }'>
            {{ row.nickname || '-' }}
          </template>
        </el-table-column>
        <el-table-column label='绑定时间'>
          <template #default='{ row }'>
            <span class='ui-text-mono'>{{ formatDateTime(row.createDate) }}</span>
          </template>
        </el-table-column>
        <el-table-column
          label='操作'
          width='100'
          fixed='right'>
          <template #default='{ row }'>
            <el-button
              link
              type='danger'
              @click='onUnbind(row)'>
              解绑
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </template>
    <el-empty
      v-else
      :image-size='96'
      description='还没有绑定第三方账号' />
  </PanelCard>
</template>

<script setup lang="ts">
import { onBeforeMount, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { PanelCard, confirmAction } from '@/components/ui';
import { AuthService } from '@/services/api';
import { formatDateTime } from '@/services/format';
import { callbackNotice, enabledProviders, myIdentities, providerLabel, redirectTo, sortedProviders, type EnabledProvider, type MyIdentity } from '@/services/third-party';

const route = useRoute();
const basePath = import.meta.env.BASE_URL;

const identities = ref<MyIdentity[]>([]);
const enabled = ref<EnabledProvider[]>([]);

const refresh = async () => {
  identities.value = myIdentities((await AuthService.myIdentities()).data?.data ?? []);
  enabled.value = sortedProviders(enabledProviders((await AuthService.identityProviders()).data?.data ?? []));
};

onBeforeMount(async () => {
  await refresh();
  const notice = callbackNotice(route.query as Record<string, unknown>);
  if (notice) {
    if (notice.type === 'success') {
      ElMessage.success(notice.text);
    } else {
      ElMessage.error(notice.text);
    }
  }
});

const onBind = async (item: EnabledProvider) => {
  const started = await AuthService.identityBindUrl({ path: { provider: item.provider }, query: { returnTo: `${basePath.replace(/\/?$/, '/')}account` } });
  const url = started.data?.data?.url;
  if (url) {
    redirectTo(url);
  }
};

const onUnbind = async (row: MyIdentity) => {
  try {
    await confirmAction({
      title: '解绑账号',
      message: `解绑后将不能用这个${providerLabel(row.provider)}账号登录本系统，且需要重新授权才能再次绑定。确认解绑吗？`,
      danger: true,
      confirmText: '解绑'
    });
  } catch {
    return;
  }
  await AuthService.unbindIdentity({ path: { id: row.id } });
  ElMessage.success('已解绑');
  refresh();
};
</script>

<route>
  {
    "name": "account"
  }
</route>
