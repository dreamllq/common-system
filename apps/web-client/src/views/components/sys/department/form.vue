<template>
  <el-form
    ref='formRef'
    :model='form'
    label-position='top'
    :rules='rules'>
    <el-form-item
      label='部门名称'
      prop='name'>
      <el-input
        v-model='form.name'
        placeholder='请输入部门名称' />
    </el-form-item>
    <el-form-item
      label='上级部门'
      prop='parentId'>
      <el-tree-select
        v-if='treeReady'
        v-model='form.parentId'
        style='width: 100%;'
        :data='parentChoices'
        :props='treeProps'
        filterable
        clearable
        check-strictly
        default-expand-all
        placeholder='不选则为根部门' />
    </el-form-item>
    <el-form-item label='排序'>
      <el-input-number v-model='form.sort' />
    </el-form-item>
    <el-form-item label='行政区划代码'>
      <el-input
        v-model='form.areaCode'
        placeholder='例如 310000，可留空'
        maxlength='12' />
    </el-form-item>
    <el-form-item
      v-if='!hiddenKeys.includes("isActive")'
      label='启用'>
      <el-switch v-model='form.isActive' />
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
import { computed, onBeforeMount, reactive, ref } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import { Department, DepartmentService } from '@/services/api';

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
  },
  excludeId: {
    type: String,
    default: ''
  }
});

const form = reactive({
  name: '',
  parentId: null as string | null,
  sort: 0,
  areaCode: '',
  isActive: true
});

const rules = reactive<FormRules>({
  name: [{ required: true, message: '请输入部门名称' }]
});

const tree = ref<Department[]>([]);
const treeReady = ref(false);

const treeProps = {
  value: 'id',
  label: 'name',
  children: 'children'
};

const prune = (nodes: Department[]): Department[] =>
  nodes
    .filter(node => node.id !== props.excludeId)
    .map(node => ({ ...node, children: prune(node.children ?? []) }));

const parentChoices = computed(() => prune(tree.value));

onBeforeMount(async () => {
  form.name = props.defaultData?.name || '';
  form.parentId = props.defaultData?.parentId ?? null;
  form.sort = props.defaultData?.sort ?? 0;
  form.areaCode = props.defaultData?.areaCode || '';
  form.isActive = props.defaultData?.isActive ?? true;
  const res = await DepartmentService.getTree();
  tree.value = res.data?.data ?? [];
  treeReady.value = true;
});

const formRef = ref<FormInstance>();

const getData = async () => {
  const valid = await formRef.value?.validate();
  if (!valid) {
    return undefined;
  }
  return {
    name: form.name.trim(),
    parentId: form.parentId || null,
    sort: form.sort,
    areaCode: form.areaCode.trim() || null,
    isActive: form.isActive
  };
};

defineExpose({ getData });
</script>
