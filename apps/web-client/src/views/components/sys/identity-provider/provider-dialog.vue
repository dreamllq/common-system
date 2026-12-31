<template>
  <FormDialog
    ref='dialog'
    :title='`配置${providerLabel(provider.provider)}登录`'
    size='md'
    @confirm='submit'>
    <el-form
      ref='formRef'
      :model='form'
      :rules='rules'
      label-width='var(--layout-form-label-width)'
      @submit.prevent>
      <FormSection :columns='2'>
        <el-form-item
          label='按钮名称'
          prop='name'>
          <el-input
            v-model='form.name'
            maxlength='64'
            placeholder='登录页按钮上的文字' />
        </el-form-item>
        <el-form-item label='权限范围'>
          <el-input
            v-model='form.scopes'
            maxlength='255'
            placeholder='留空使用平台缺省值' />
        </el-form-item>
        <el-form-item
          label='AppID'
          prop='clientId'>
          <el-input
            v-model='form.clientId'
            maxlength='255'
            placeholder='在第三方平台创建应用后得到' />
        </el-form-item>
        <el-form-item label='AppSecret'>
          <el-input
            v-model='form.clientSecret'
            type='password'
            show-password
            autocomplete='new-password'
            :placeholder='secretSet ? "已设置，留空表示不修改" : "请输入"' />
        </el-form-item>
      </FormSection>
      <FormSection
        title='回调与接口'
        divided>
        <el-form-item label='回调地址'>
          <el-input
            v-model='form.redirectUri'
            maxlength='500'
            :placeholder='computedRedirect' />
          <p class='form-help'>
            把这个地址填到第三方应用的授权回调里；留空时自动生成。
          </p>
        </el-form-item>
        <el-form-item label='接口地址'>
          <div class='provider-dialog__endpoints'>
            <el-input
              v-model='form.endpoints.authorize'
              placeholder='授权地址，留空用官方地址' />
            <el-input
              v-model='form.endpoints.token'
              placeholder='换取令牌地址，留空用官方地址' />
            <el-input
              v-model='form.endpoints.user'
              placeholder='用户信息地址，留空用官方地址' />
          </div>
          <p class='form-help'>
            只有测试环境才需要改。
          </p>
        </el-form-item>
      </FormSection>
      <FormSection
        title='登录选项'
        :columns='2'
        divided>
        <el-form-item label='自动注册'>
          <el-switch v-model='form.autoRegister' />
          <p class='form-help'>
            第一次见到的第三方账号自动注册为客户账号；关闭后须先用其它方式登录再绑定。
          </p>
        </el-form-item>
        <el-form-item label='启用'>
          <el-switch v-model='form.enabled' />
          <p class='form-help'>
            启用后登录页出现对应的按钮。
          </p>
        </el-form-item>
      </FormSection>
    </el-form>
  </FormDialog>
</template>

<script setup lang='ts'>
import { reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { FormDialog, FormSection } from '@/components/ui';
import { AuthzService } from '@/services/api';
import { providerLabel, type ProviderView } from '@/services/third-party';

const emit = defineEmits<{ saved: [] }>();

const dialog = ref<InstanceType<typeof FormDialog>>();
const formRef = ref<FormInstance>();
const provider = ref<ProviderView>({ provider: '', name: '', enabled: false, clientId: '', secretSet: false, scopes: '', autoRegister: false, redirectUri: '', endpoints: null });
const secretSet = ref(false);
const computedRedirect = ref('');

const defaults = () => ({
  name: '',
  clientId: '',
  clientSecret: '',
  scopes: '',
  redirectUri: '',
  autoRegister: false,
  enabled: false,
  endpoints: { authorize: '', token: '', user: '' }
});

const form = reactive(defaults());

const rules: FormRules = {
  name: [{ required: true, message: '请输入按钮名称', trigger: 'blur' }]
};

const open = async (view: ProviderView): Promise<boolean> => {
  provider.value = view;
  secretSet.value = view.secretSet === true;
  computedRedirect.value = view.redirectUri;
  Object.assign(form, defaults(), {
    name: view.name ?? '',
    clientId: view.clientId ?? '',
    scopes: view.scopes ?? '',
    redirectUri: view.redirectUri ?? '',
    autoRegister: view.autoRegister === true,
    enabled: view.enabled === true,
    endpoints: {
      authorize: view.endpoints?.authorize ?? '',
      token: view.endpoints?.token ?? '',
      user: view.endpoints?.user ?? ''
    }
  });
  return dialog.value!.open();
};

const submit = async () => {
  await formRef.value?.validate();
  const endpoints = Object.fromEntries(Object.entries(form.endpoints).filter(([, value]) => value.trim().length > 0));
  await AuthzService.identityProviderUpdate({
    path: { provider: provider.value.provider as never },
    body: {
      name: form.name.trim(),
      clientId: form.clientId.trim(),
      clientSecret: form.clientSecret.length > 0 ? form.clientSecret : undefined,
      scopes: form.scopes.trim(),
      redirectUri: form.redirectUri.trim(),
      autoRegister: form.autoRegister,
      enabled: form.enabled,
      endpoints
    } as never
  });
  ElMessage.success('已保存');
  emit('saved');
};

defineExpose({ open });
</script>

<style lang='scss' scoped>
.provider-dialog__endpoints {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  width: 100%;
}
</style>
