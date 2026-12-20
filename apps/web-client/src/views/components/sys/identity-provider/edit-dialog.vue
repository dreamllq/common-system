<template>
  <el-dialog
    v-model='dialogVisible'
    :title='`配置${providerLabel(provider.provider)}登录`'
    width='560px'
    class='scroll-body'
    top='5vh'
    @closed='onClosed'>
    <biz-form
      v-if='dialogVisible'
      ref='formRef'
      :provider='provider' />
    <template #footer>
      <el-button @click='dialogVisible = false'>
        取消
      </el-button>
      <el-button
        type='primary'
        @click='onSubmit'>
        保存
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang='ts'>
import { ref } from 'vue';
import Deferred from 'simple-deferred2';
import { ElMessage } from 'element-plus';
import { AuthzService } from '@/services/api';
import { providerLabel, providerViews, type ProviderView } from '@/services/third-party';
import BizForm from './form.vue';

type FormData = NonNullable<Awaited<ReturnType<InstanceType<typeof BizForm>['getData']>>>;

const props = defineProps<{ provider: ProviderView }>();
const emit = defineEmits<{ saved: [view: ProviderView] }>();

const dialogVisible = ref(false);
const formRef = ref<{ getData: () => Promise<FormData | undefined> }>();
let deferred: Deferred<ProviderView> | null = null;

const onSubmit = async () => {
  const data = await formRef.value?.getData();
  if (!data) {
    return;
  }
  const response = await AuthzService.identityProviderUpdate({
    path: { provider: props.provider.provider as never },
    body: data as never
  });
  const saved = providerViews(response.data?.data ?? [])[0];
  ElMessage.success('已保存');
  dialogVisible.value = false;
  deferred?.resolve?.(saved);
};

const onClosed = () => {
  deferred?.reject?.();
  deferred = null;
};

const open = (): Promise<ProviderView> => {
  deferred = new Deferred<ProviderView>();
  dialogVisible.value = true;
  return deferred.promise;
};

defineExpose({ open });
void emit;
</script>
