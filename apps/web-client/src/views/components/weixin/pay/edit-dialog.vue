<template>
  <el-dialog
    v-model='dialogVisible'
    title='编辑'
    width='500px'
    @closed='onClosed'
  >
    <biz-form
      v-if='dialogVisible === true && loadingDataFlag === false'
      ref='formRef'
      :default-data='editDefaultData'
      :disabled-keys='["name"]' />
    <div v-else v-loading='true' style='height: 50px;' />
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
import { ref, reactive } from 'vue';
import BizForm from './form.vue';
import Deferred from 'simple-deferred2';
import { ElMessage } from 'element-plus';
import { WeixinPayService } from '@/services/api';

const dialogVisible = ref(false);
const formRef = ref<InstanceType<typeof BizForm> | null>(null);
let deferred: Deferred | null = null;
let success = false;
let id = '';

const uploadedFileId = (value: unknown) => (value ? (value as { fileId?: string }).fileId : undefined);

const onSubmit = async () => {
  const data = await formRef.value!.getData();

  await WeixinPayService.update({
    path: { id },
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
  ElMessage.success('编辑成功');
};

const onClosed = () => {
  success === true ? deferred!.resolve() : deferred!.reject();
  deferred = null;
};

const editDefaultData = reactive({
  name: '',
  mchid: '',
  apiV3Key: '',
  serialNo: '',
  platformSerial: '',
  notifyUrl: ''
});
const loadingDataFlag = ref(false);

const edit = async (data:{ id:string }) => {
  success = false;
  loadingDataFlag.value = true;
  id = data.id;
  deferred = new Deferred();
  dialogVisible.value = true;

  // TODO 接口调用
  const res = await WeixinPayService.get({ path: { id } });
  editDefaultData.name = res.data?.data.name ?? '';
  editDefaultData.mchid = res.data?.data.mchid ?? '';
  editDefaultData.apiV3Key = res.data?.data.apiV3Key ?? '';
  editDefaultData.serialNo = res.data?.data.serialNo ?? '';
  editDefaultData.platformSerial = res.data?.data.platformSerial ?? '';
  editDefaultData.notifyUrl = res.data?.data.notifyUrl ?? '';

  loadingDataFlag.value = false;
  return deferred.promise;
};

defineExpose({ edit });
</script>

<style scoped>

</style>