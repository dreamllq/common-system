<template>
  <el-dialog
    v-model='dialogVisible'
    title='登记外部系统'
    width='500px'
    @closed='onClosed'>
    <biz-form
      v-if='dialogVisible'
      ref='formRef'
      :hidden-keys='["isActive"]' />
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
import { AuthzService } from '@/services/api';
import BizForm from './form.vue';

type FormData = { code: string; name: string; desc: string; isActive: boolean };

const dialogVisible = ref(false);
const formRef = ref<{ getData: () => Promise<FormData | undefined> }>();
let deferred: Deferred<void> | null = null;
let success = false;

const onSubmit = async () => {
  const data = await formRef.value?.getData();
  if (!data) {
    return;
  }
  await AuthzService.createSystem({ body: { code: data.code, name: data.name, desc: data.desc, kind: 'external' } });
  success = true;
  dialogVisible.value = false;
  ElMessage.success('登记成功');
};

const onClosed = () => {
  if (success) {
    deferred?.resolve?.(undefined);
  } else {
    deferred?.reject?.();
  }
  deferred = null;
};

const create = (): Promise<void> => {
  success = false;
  deferred = new Deferred<void>();
  dialogVisible.value = true;
  return deferred.promise;
};

defineExpose({ create });
</script>
