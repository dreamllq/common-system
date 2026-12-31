<template>
  <FormDialog
    ref='dialog'
    :title='isEdit ? "编辑系统" : "接入系统"'
    :confirm-text='isEdit ? "保存" : "接入"'
    @confirm='submit'>
    <el-form
      ref='formRef'
      :model='form'
      :rules='rules'
      label-width='var(--layout-form-label-width)'
      @submit.prevent>
      <el-form-item
        label='系统代码'
        prop='code'>
        <el-input
          v-model='form.code'
          :disabled='isEdit'
          maxlength='64'
          placeholder='小写字母、数字、中划线，例如 crm' />
        <p class='form-help'>
          账号的“可登录系统”和角色的“所属系统”都用它来指代这个系统。
        </p>
      </el-form-item>
      <el-form-item
        label='系统名称'
        prop='name'>
        <el-input
          v-model='form.name'
          maxlength='64'
          placeholder='例如：CRM' />
      </el-form-item>
      <el-form-item label='描述'>
        <el-input
          v-model='form.desc'
          type='textarea'
          :rows='2'
          maxlength='200'
          show-word-limit
          placeholder='这个系统是做什么的' />
      </el-form-item>
      <el-form-item
        v-if='isEdit && !consoleBuiltin'
        label='启用'>
        <el-switch v-model='form.isActive' />
        <p class='form-help'>
          停用后，只属于这个系统的账号和角色都不能再登录。
        </p>
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang='ts'>
import { reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { FormDialog } from '@/components/ui';
import { AuthzService, type IamSystem } from '@/services/api';

const emit = defineEmits<{ saved: [] }>();

const dialog = ref<InstanceType<typeof FormDialog>>();
const formRef = ref<FormInstance>();
const isEdit = ref(false);
const editingId = ref('');
const consoleBuiltin = ref(false);

const form = reactive({
  code: '',
  name: '',
  desc: '',
  isActive: true
});

const rules: FormRules = {
  code: [
    { required: true, message: '请输入系统代码', trigger: 'blur' },
    { pattern: /^[a-z0-9][a-z0-9-]*$/, message: '只能使用小写字母、数字和中划线，并以字母或数字开头', trigger: 'blur' }
  ],
  name: [{ required: true, message: '请输入系统名称', trigger: 'blur' }]
};

const reset = () =>
  Object.assign(form, {
    code: '',
    name: '',
    desc: '',
    isActive: true
  });

const create = async (): Promise<boolean> => {
  reset();
  isEdit.value = false;
  editingId.value = '';
  consoleBuiltin.value = false;
  return dialog.value!.open();
};

const edit = async (id: string): Promise<boolean> => {
  const system = ((await AuthzService.listSystems()).data?.data as IamSystem[] | undefined)?.find(item => item.id === id);
  reset();
  isEdit.value = true;
  editingId.value = id;
  consoleBuiltin.value = system?.builtin === true && system?.code === 'console';
  Object.assign(form, {
    code: system?.code ?? '',
    name: system?.name ?? '',
    desc: system?.desc ?? '',
    isActive: system?.isActive ?? true
  });
  return dialog.value!.open();
};

const submit = async () => {
  await formRef.value?.validate();
  if (isEdit.value) {
    await AuthzService.updateSystem({
      path: { id: editingId.value },
      body: { name: form.name.trim(), desc: form.desc.trim(), ...(consoleBuiltin.value ? {} : { isActive: form.isActive }) }
    });
    ElMessage.success('已保存');
  } else {
    await AuthzService.createSystem({
      body: { code: form.code.trim(), name: form.name.trim(), desc: form.desc.trim(), kind: 'external' }
    });
    ElMessage.success('已接入');
  }
  emit('saved');
};

defineExpose({ create, edit });
</script>
