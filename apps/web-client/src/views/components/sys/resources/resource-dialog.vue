<template>
  <FormDialog
    ref='dialog'
    :title='isEdit ? "编辑权限" : "创建权限"'
    :confirm-text='isEdit ? "保存" : "创建"'
    :description='isEdit ? "代码声明的权限改不了名称；删除后在下一次服务启动时会重新登记。" : undefined'
    @confirm='submit'>
    <el-form
      ref='formRef'
      :model='form'
      :rules='rules'
      label-width='var(--layout-form-label-width)'
      @submit.prevent>
      <el-form-item
        label='权限名称'
        prop='name'>
        <el-input
          v-model='form.name'
          :disabled='isEdit'
          maxlength='64'
          placeholder='例如：订单管理-查询' />
      </el-form-item>
      <el-form-item
        label='权限键'
        prop='key'>
        <el-input
          v-model='form.key'
          class='ui-text-mono'
          maxlength='64'
          placeholder='例如：order_read' />
        <p class='form-help'>
          代码里用这个键声明接口需要的权限，只能用小写字母、数字和下划线。
        </p>
      </el-form-item>
      <el-form-item label='说明'>
        <el-input
          v-model='form.desc'
          type='textarea'
          :rows='3'
          maxlength='200'
          show-word-limit
          placeholder='这个权限控制什么' />
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang='ts'>
import { reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { FormDialog } from '@/components/ui';
import { ResourcesService, type Resource } from '@/services/api';

const emit = defineEmits<{ saved: [] }>();

const dialog = ref<InstanceType<typeof FormDialog>>();
const formRef = ref<FormInstance>();
const isEdit = ref(false);
const editingId = ref('');

const form = reactive({ name: '', key: '', desc: '' });

const rules: FormRules = {
  name: [{ required: true, message: '请输入权限名称', trigger: 'blur' }],
  key: [
    { required: true, message: '请输入权限键', trigger: 'blur' },
    { pattern: /^[a-z][a-z0-9_]*$/, message: '只能使用小写字母、数字和下划线，并以字母开头', trigger: 'blur' }
  ]
};

const reset = () =>
  Object.assign(form, {
    name: '',
    key: '',
    desc: ''
  });

const create = async (): Promise<boolean> => {
  reset();
  isEdit.value = false;
  editingId.value = '';
  return dialog.value!.open();
};

const edit = async (id: string): Promise<boolean> => {
  const resource = (await ResourcesService.get({ path: { id } })).data?.data as Resource | undefined;
  reset();
  isEdit.value = true;
  editingId.value = id;
  Object.assign(form, {
    name: resource?.name ?? '',
    key: resource?.key ?? '',
    desc: resource?.desc ?? ''
  });
  return dialog.value!.open();
};

const submit = async () => {
  await formRef.value?.validate();
  const body = { name: form.name.trim(), key: form.key.trim(), desc: form.desc.trim() };
  if (isEdit.value) {
    await ResourcesService.update({ path: { id: editingId.value }, body });
    ElMessage.success('已保存');
  } else {
    await ResourcesService.create({ body });
    ElMessage.success('已创建');
  }
  emit('saved');
};

defineExpose({ create, edit });
</script>
