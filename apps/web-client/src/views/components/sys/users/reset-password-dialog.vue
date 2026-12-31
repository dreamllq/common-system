<template>
  <FormDialog
    ref='dialog'
    title='重置密码'
    :description='`重置后「${account}」已登录的会话会全部失效，下次登录须先修改密码。`'
    confirm-text='重置密码'
    @confirm='submit'>
    <el-form
      ref='formRef'
      :model='form'
      :rules='rules'
      label-width='var(--layout-form-label-width)'
      @submit.prevent>
      <el-form-item
        label='新密码'
        prop='password'>
        <el-input
          v-model='form.password'
          type='password'
          show-password
          autocomplete='new-password'
          placeholder='至少 8 位，含大写、小写、数字、符号中的 3 类' />
      </el-form-item>
      <el-form-item
        label='确认密码'
        prop='confirm'>
        <el-input
          v-model='form.confirm'
          type='password'
          show-password
          autocomplete='new-password'
          placeholder='再输入一次新密码' />
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang='ts'>
import { reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { FormDialog } from '@/components/ui';
import { UsersService, type User } from '@/services/api';
import { meetsPasswordPolicy } from '@/services/password-policy';

const dialog = ref<InstanceType<typeof FormDialog>>();
const formRef = ref<FormInstance>();
const form = reactive({ password: '', confirm: '' });
const target = ref<{ id: string; username: string }>({ id: '', username: '' });
const account = ref('');

const rules: FormRules = {
  password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) =>
        callback(meetsPasswordPolicy(value ?? '') ? undefined : new Error('至少 8 位，且包含大写字母、小写字母、数字、符号中的 3 类')),
      trigger: 'blur'
    }
  ],
  confirm: [
    {
      validator: (_rule, value: string, callback) => callback(value === form.password ? undefined : new Error('两次输入的密码不一致')),
      trigger: 'blur'
    }
  ]
};

const open = (row: Pick<User, 'id' | 'username' | 'nickName'>): Promise<boolean> => {
  Object.assign(form, { password: '', confirm: '' });
  target.value = { id: row.id, username: row.username };
  account.value = row.username || row.nickName || '该用户';
  return dialog.value!.open();
};

const submit = async () => {
  await formRef.value?.validate();
  await UsersService.resetPassword({ path: { id: target.value.id }, body: { password: form.password } });
  ElMessage.success('已重置密码，该用户下次登录须先修改密码');
};

defineExpose({ open });
</script>
