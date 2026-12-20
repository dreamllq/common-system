<template>
  <el-form
    ref='formRef'
    :model='form'
    label-position='top'
    :rules='rules'>
    <el-form-item
      label='系统代码'
      prop='code'>
      <el-input
        v-model='form.code'
        :disabled='disabledKeys.includes("code")'
        placeholder='小写字母、数字、中划线，例如 crm' />
    </el-form-item>
    <el-form-item
      label='系统名称'
      prop='name'>
      <el-input
        v-model='form.name'
        placeholder='请输入系统名称' />
    </el-form-item>
    <el-form-item label='描述'>
      <el-input
        v-model='form.desc'
        type='textarea'
        placeholder='请输入描述' />
    </el-form-item>
    <el-form-item
      v-if='!hiddenKeys.includes("isActive")'
      label='启用'>
      <el-switch v-model='form.isActive' />
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
import { onBeforeMount, reactive, ref } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import type { IamSystem } from '@/services/api';

const props = defineProps({
  defaultData: {
    type: Object as () => Partial<IamSystem>,
    default: () => ({})
  },
  disabledKeys: {
    type: Array as () => string[],
    default: () => []
  },
  hiddenKeys: {
    type: Array as () => string[],
    default: () => []
  }
});

const form = reactive({
  code: '',
  name: '',
  desc: '',
  isActive: true
});

const rules = reactive<FormRules>({
  code: [
    { required: true, message: '请输入系统代码' },
    { pattern: /^[a-z0-9][a-z0-9-]*$/, message: '只能使用小写字母、数字和中划线，并以字母或数字开头' }
  ],
  name: [{ required: true, message: '请输入系统名称' }]
});

onBeforeMount(() => {
  form.code = props.defaultData?.code ?? '';
  form.name = props.defaultData?.name ?? '';
  form.desc = props.defaultData?.desc ?? '';
  form.isActive = props.defaultData?.isActive ?? true;
});

const formRef = ref<FormInstance>();

const getData = async () => {
  const valid = await formRef.value?.validate();
  if (!valid) {
    return undefined;
  }
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    desc: form.desc.trim(),
    isActive: form.isActive
  };
};

defineExpose({ getData });
</script>
