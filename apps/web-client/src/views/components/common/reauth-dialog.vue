<template>
  <el-dialog
    v-model='visible'
    title='验证身份'
    width='400px'
    :close-on-click-modal='false'
    align-center>
    <el-alert
      type='info'
      show-icon
      :closable='false'
      title='这是一项高风险操作，请输入当前账号的密码确认是你本人' />
    <el-form
      ref='formRef'
      :model='form'
      label-position='top'
      :rules='rules'
      @submit.prevent='onSubmit'>
      <el-form-item
        label='密码'
        prop='password'
        style='margin-top: 16px;'>
        <el-input
          v-model='form.password'
          type='password'
          show-password
          autocomplete='current-password' />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click='onCancel'>
        取消
      </el-button>
      <el-button
        type='primary'
        :loading='submitting'
        @click='onSubmit'>
        确认
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang='ts'>
import { computed, reactive, ref } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import { AuthService } from '@/services/api';
import { finishReauth, isReauthVisible } from '@/services/step-up';

const form = reactive({ password: '' });
const rules = reactive<FormRules>({
  password: [{ required: true, message: '请输入密码' }]
});

const visible = computed({
  get: () => isReauthVisible.value,
  set: (value: boolean) => {
    if (!value) {
      finishReauth(false);
    }
  }
});

const formRef = ref<FormInstance>();
const submitting = ref(false);

const reset = () => {
  form.password = '';
  formRef.value?.clearValidate();
};

const onSubmit = async () => {
  const valid = await formRef.value?.validate();
  if (!valid) {
    return;
  }
  submitting.value = true;
  try {
    await AuthService.reauth({ body: { password: form.password } });
    finishReauth(true);
  } finally {
    reset();
    submitting.value = false;
  }
};

const onCancel = () => {
  reset();
  finishReauth(false);
};
</script>
