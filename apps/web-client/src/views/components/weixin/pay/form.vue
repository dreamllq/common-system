<template>
  <el-form
    ref='formRef'
    :model='form'
    label-position='top'
    :rules='rules'>
    <el-form-item label='支付配置名称' prop='name'>
      <el-input v-model='form.name' placeholder='请输入支付配置名称' />
    </el-form-item>
    <el-form-item label='商户号 mchid' prop='mchid'>
      <el-input v-model='form.mchid' placeholder='请输入微信支付商户号' />
    </el-form-item>
    <el-form-item label='APIv3 密钥' prop='apiV3Key'>
      <el-input v-model='form.apiV3Key' placeholder='32 个字符的 APIv3 密钥' />
    </el-form-item>
    <el-form-item label='商户 API 证书序列号' prop='serialNo'>
      <el-input v-model='form.serialNo' placeholder='请输入商户 API 证书序列号' />
    </el-form-item>
    <el-form-item label='商户 API 私钥' prop='privateKey'>
      <single-upload-file v-model='form.privateKey' />
    </el-form-item>
    <el-form-item label='微信支付公钥 ID' prop='platformSerial'>
      <el-input v-model='form.platformSerial' placeholder='例如 PUB_KEY_ID_0114xxxx' />
    </el-form-item>
    <el-form-item label='微信支付公钥' prop='platformPublicKey'>
      <single-upload-file v-model='form.platformPublicKey' />
    </el-form-item>
    <el-form-item label='支付通知地址' prop='notifyUrl'>
      <el-input v-model='form.notifyUrl' placeholder='请输入支付通知地址' />
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
import { cloneDeep } from 'lodash';
import { reactive, ref, onBeforeMount } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import SingleUploadFile from '@/views/components/common/single-upload-file.vue';

const props = defineProps({
  defaultData: {
    type: Object,
    default: () => ({})
  },
  disabledKeys: {
    type: Array,
    default: () => []
  },
  hiddenKeys: {
    type: Array,
    default: () => []
  }
});

const form = reactive({
  name: '',
  mchid: '',
  apiV3Key: '',
  serialNo: '',
  privateKey: '',
  platformSerial: '',
  platformPublicKey: '',
  notifyUrl: ''
});

const rules = reactive<FormRules>({
  name: [
    {
      required: true,
      message: '请输入支付配置名称' 
    }
  ],
  mchid: [
    {
      required: true,
      message: '请输入商户号'
    }
  ]
});

onBeforeMount(() => {
  form.name = props.defaultData?.name || '';
  form.mchid = props.defaultData?.mchid || '';
  form.apiV3Key = props.defaultData?.apiV3Key || '';
  form.serialNo = props.defaultData?.serialNo || '';
  form.platformSerial = props.defaultData?.platformSerial || '';
  form.notifyUrl = props.defaultData?.notifyUrl || '';
});

const formRef = ref<FormInstance>();

const getData = async () => {
  await formRef.value!.validate();
  return cloneDeep(form);
};

defineExpose({ getData });
</script>

<style scoped>

</style>
