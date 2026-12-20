<template>
  <el-dialog
    v-model='visible'
    title='修改密码'
    width='420px'
    :close-on-click-modal='false'
    :close-on-press-escape='!forced'
    :show-close='!forced'
    align-center>
    <el-alert
      v-if='forced'
      type='warning'
      show-icon
      :closable='false'
      title='首次登录或密码已被重置，请先修改密码后再继续操作' />
    <el-form
      ref='formRef'
      :model='form'
      label-position='top'
      :rules='rules'
      @submit.prevent>
      <el-form-item
        label='当前密码'
        prop='oldPassword'>
        <el-input
          v-model='form.oldPassword'
          type='password'
          show-password
          autocomplete='current-password' />
      </el-form-item>
      <el-form-item
        label='新密码'
        prop='newPassword'>
        <el-input
          v-model='form.newPassword'
          type='password'
          show-password
          autocomplete='new-password'
          placeholder='至少 8 位，含大写字母、小写字母、数字、符号中的 3 类' />
      </el-form-item>
      <el-form-item
        label='确认新密码'
        prop='confirmPassword'>
        <el-input
          v-model='form.confirmPassword'
          type='password'
          show-password
          autocomplete='new-password' />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button
        v-if='!forced'
        @click='visible = false'>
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
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { AuthService } from '@/services/api';
import {
  dismissPasswordChange,
  isPasswordChangeRequired,
  isPasswordChangeVisible,
  passwordChangeDone
} from '@/services/password-change';

const form = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
});

const rules = reactive<FormRules>({
  oldPassword: [{ required: true, message: '请输入当前密码' }],
  newPassword: [
    { required: true, message: '请输入新密码' },
    {
      validator: (_rule, value: string, callback) => {
        if (value === form.oldPassword) {
          callback(new Error('新密码不能与当前密码相同'));
        } else {
          callback();
        }
      }
    }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码' },
    {
      validator: (_rule, value: string, callback) => {
        if (value !== form.newPassword) {
          callback(new Error('两次输入的新密码不一致'));
        } else {
          callback();
        }
      }
    }
  ]
});

const forced = computed(() => isPasswordChangeRequired.value);
const visible = computed({
  get: () => isPasswordChangeVisible.value,
  set: (value: boolean) => {
    if (!value) {
      dismissPasswordChange();
    }
  }
});

const formRef = ref<FormInstance>();
const submitting = ref(false);

const reset = () => {
  form.oldPassword = '';
  form.newPassword = '';
  form.confirmPassword = '';
  formRef.value?.clearValidate();
};

const onSubmit = async () => {
  const valid = await formRef.value?.validate();
  if (!valid) {
    return;
  }
  const wasForced = forced.value;
  submitting.value = true;
  try {
    await AuthService.changePassword({
      body: { oldPassword: form.oldPassword, newPassword: form.newPassword }
    });
    passwordChangeDone();
    reset();
    ElMessage.success('密码已修改，其它设备上的登录已失效');
    if (wasForced) {
      window.location.reload();
    }
  } finally {
    submitting.value = false;
  }
};
</script>
