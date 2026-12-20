<template>
  <el-dialog
    v-model='dialogVisible'
    title='创建'
    width='500px'
    @closed='onClosed'
  >
    <biz-form v-if='dialogVisible' ref='formRef' />
    <template #footer>
      <span class='dialog-footer'>
        <el-button @click='dialogVisible = false'>取消</el-button>
        <el-button type='primary' @click='onSubmit'>
          确认
        </el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import BizForm from './form.vue';
import Deferred from 'simple-deferred2';
import { ElMessage } from 'element-plus';
import { WeixinPayService } from '@/services/api';

const dialogVisible = ref(false);
const formRef = ref<InstanceType<typeof BizForm> | null>(null);
let deferred: Deferred | null = null;
let success = false;

const uploadedFileId = (value: unknown) => (value ? (value as { fileId?: string }).fileId : undefined);

const onSubmit = async () => {
  const data = await formRef.value!.getData();
  await WeixinPayService.create({
    body: {
      mchid: data.mchid,
      name: data.name,
      notifyUrl: data.notifyUrl,
      apiV3Key: data.apiV3Key,
      serialNo: data.serialNo,
      privateKey: uploadedFileId(data.privateKey),
      platformSerial: data.platformSerial,
      platformPublicKey: uploadedFileId(data.platformPublicKey)
    }
  });
  success = true;
  dialogVisible.value = false;
  ElMessage.success('创建成功');
};

const onClosed = () => {
  success === true ? deferred!.resolve() : deferred!.reject();
  deferred = null;
};

const create = () => {
  success = false;
  deferred = new Deferred();
  dialogVisible.value = true;
  return deferred.promise;
};

defineExpose({ create });
</script>

<style scoped>

</style>