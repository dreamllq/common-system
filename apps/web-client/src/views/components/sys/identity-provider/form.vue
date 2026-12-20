<template>
  <el-form
    ref='formRef'
    :model='form'
    label-position='top'
    :rules='rules'>
    <el-form-item label='登录按钮上的名字'>
      <el-input
        v-model='form.name'
        maxlength='64' />
    </el-form-item>
    <el-form-item label='AppID / ClientID / AppKey'>
      <el-input
        v-model='form.clientId'
        maxlength='255'
        placeholder='在第三方平台创建应用后得到' />
    </el-form-item>
    <el-form-item label='AppSecret / ClientSecret'>
      <el-input
        v-model='form.clientSecret'
        type='password'
        show-password
        autocomplete='new-password'
        :placeholder='secretSet ? "已设置，留空表示不修改" : "请输入"' />
    </el-form-item>
    <el-form-item label='权限范围'>
      <el-input
        v-model='form.scopes'
        maxlength='255'
        placeholder='留空使用平台缺省值' />
    </el-form-item>
    <el-form-item label='回调地址'>
      <el-input
        v-model='form.redirectUri'
        maxlength='500'
        :placeholder='computedRedirect' />
      <div class='hint'>
        把这个地址填到第三方应用的授权回调里；留空时自动生成。
      </div>
    </el-form-item>
    <el-form-item label='接口地址（测试环境才改）'>
      <el-input
        v-model='form.endpoints.authorize'
        placeholder='授权地址，留空用官方地址' />
      <el-input
        v-model='form.endpoints.token'
        placeholder='换取令牌地址，留空用官方地址' />
      <el-input
        v-model='form.endpoints.user'
        placeholder='用户信息地址，留空用官方地址' />
    </el-form-item>
    <el-form-item label='自动注册'>
      <el-switch v-model='form.autoRegister' />
      <div class='hint'>
        第一次见到的第三方账号自动注册为客户账号；关闭后须先用其它方式登录再绑定。
      </div>
    </el-form-item>
    <el-form-item label='启用'>
      <el-switch v-model='form.enabled' />
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
import { onBeforeMount, reactive, ref } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import type { ProviderView } from '@/services/third-party';

const props = defineProps<{ provider: ProviderView }>();
const formRef = ref<FormInstance>();

const form = reactive({
  name: '',
  clientId: '',
  clientSecret: '',
  scopes: '',
  redirectUri: '',
  autoRegister: false,
  enabled: false,
  endpoints: { authorize: '', token: '', user: '' }
});

const secretSet = props.provider.secretSet === true;
const computedRedirect = props.provider.redirectUri;

const rules = reactive<FormRules>({
  name: [{ required: true, message: '请输入名字' }]
});

onBeforeMount(() => {
  form.name = props.provider.name ?? '';
  form.clientId = props.provider.clientId ?? '';
  form.scopes = props.provider.scopes ?? '';
  form.redirectUri = props.provider.redirectUri ?? '';
  form.autoRegister = props.provider.autoRegister === true;
  form.enabled = props.provider.enabled === true;
  form.endpoints = {
    authorize: props.provider.endpoints?.authorize ?? '',
    token: props.provider.endpoints?.token ?? '',
    user: props.provider.endpoints?.user ?? ''
  };
});

const getData = async () => {
  const valid = await formRef.value?.validate();
  if (!valid) {
    return undefined;
  }
  const endpoints = Object.fromEntries(Object.entries(form.endpoints).filter(([, value]) => value.trim().length > 0));
  return {
    name: form.name.trim(),
    clientId: form.clientId.trim(),
    clientSecret: form.clientSecret.length > 0 ? form.clientSecret : undefined,
    scopes: form.scopes.trim(),
    redirectUri: form.redirectUri.trim(),
    autoRegister: form.autoRegister,
    enabled: form.enabled,
    endpoints
  };
};

defineExpose({ getData });
</script>

<style scoped>
.hint {
  width: 100%;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.el-form-item .el-input + .el-input {
  margin-top: 8px;
}
</style>
