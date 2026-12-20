<template>
  <el-dialog
    v-model='dialogVisible'
    title='编辑系统'
    width='500px'
    @closed='onClosed'>
    <biz-form
      v-if='dialogVisible === true && loading === false'
      ref='formRef'
      :default-data='system'
      :disabled-keys='["code"]' />
    <div
      v-else
      v-loading='true'
      style='height: 50px;' />
    <template #footer>
      <el-button @click='dialogVisible = false'>
        取消
      </el-button>
      <el-button
        type='primary'
        @click='onSubmit'>
        确认
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang='ts'>
import { ref } from 'vue';
import Deferred from 'simple-deferred2';
import { ElMessage } from 'element-plus';
import { IamSystem, AuthzService } from '@/services/api';
import BizForm from './form.vue';

type FormData = { code: string; name: string; desc: string; isActive: boolean };

const dialogVisible = ref(false);
const formRef = ref<{ getData: () => Promise<FormData | undefined> }>();
const system = ref<Partial<IamSystem>>({});
const loading = ref(false);
let deferred: Deferred<void> | null = null;
let success = false;

const onSubmit = async () => {
  const data = await formRef.value?.getData();
  if (!data) {
    return;
  }
  const consoleBuiltin = system.value.builtin === true && system.value.code === 'console';
  await AuthzService.updateSystem({
    path: { id: system.value.id ?? '' },
    body: { name: data.name, desc: data.desc, ...(consoleBuiltin ? {} : { isActive: data.isActive }) }
  });
  success = true;
  dialogVisible.value = false;
  ElMessage.success('编辑成功');
};

const onClosed = () => {
  if (success) {
    deferred?.resolve?.(undefined);
  } else {
    deferred?.reject?.();
  }
  deferred = null;
};

const edit = async ({ id }: { id: string }): Promise<void> => {
  success = false;
  loading.value = true;
  deferred = new Deferred<void>();
  dialogVisible.value = true;
  system.value = (await AuthzService.listSystems()).data?.data?.find((item: IamSystem) => item.id === id) ?? { id };
  loading.value = false;
  return deferred.promise;
};

defineExpose({ edit });
</script>
