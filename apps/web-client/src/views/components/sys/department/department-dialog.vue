<template>
  <FormDialog
    ref='dialog'
    :title='title'
    :confirm-text='isEdit ? "保存" : "创建"'
    @confirm='submit'>
    <el-form
      ref='formRef'
      :model='form'
      :rules='rules'
      label-width='var(--layout-form-label-width)'
      @submit.prevent>
      <el-form-item
        label='部门名称'
        prop='name'>
        <el-input
          v-model='form.name'
          maxlength='64'
          placeholder='例如：华东大区' />
      </el-form-item>
      <el-form-item label='上级部门'>
        <el-tree-select
          v-model='form.parentId'
          :data='parentChoices'
          :props='treeProps'
          filterable
          clearable
          check-strictly
          default-expand-all
          placeholder='不选则为根部门' />
      </el-form-item>
      <el-form-item label='排序'>
        <el-input-number
          v-model='form.sort'
          :min='0'
          controls-position='right' />
        <p class='form-help'>
          数字越小越靠前。
        </p>
      </el-form-item>
      <el-form-item label='行政区划代码'>
        <el-input
          v-model='form.areaCode'
          maxlength='12'
          placeholder='可选，例如 310000' />
      </el-form-item>
      <el-form-item
        v-if='isEdit'
        label='启用'>
        <el-switch v-model='form.isActive' />
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { FormDialog } from '@/components/ui';
import { Department, DepartmentService } from '@/services/api';

type DepartmentDetail = Partial<Department> & { parentId?: string | null };

const emit = defineEmits<{ saved: [parentId: string | null] }>();

const dialog = ref<InstanceType<typeof FormDialog>>();
const formRef = ref<FormInstance>();
const isEdit = ref(false);
const editingId = ref('');
const fixedParentId = ref<string | null>(null);

const form = reactive({
  name: '',
  parentId: null as string | null,
  sort: 0,
  areaCode: '',
  isActive: true
});

const rules: FormRules = {
  name: [{ required: true, message: '请输入部门名称', trigger: 'blur' }]
};

const title = computed(() => (isEdit.value ? '编辑部门' : fixedParentId.value ? '创建下级部门' : '创建根部门'));

const tree = ref<Department[]>([]);
const treeProps = { value: 'id', label: 'name', children: 'children' };

const prune = (nodes: Department[]): Department[] =>
  nodes
    .filter(node => node.id !== editingId.value)
    .map(node => ({ ...node, children: prune(node.children ?? []) }));

const parentChoices = computed(() => prune(tree.value));

const loadTree = async () => {
  tree.value = ((await DepartmentService.getTree()).data?.data ?? []) as Department[];
};

const reset = () =>
  Object.assign(form, {
    name: '',
    parentId: fixedParentId.value,
    sort: 0,
    areaCode: '',
    isActive: true
  });

const create = async (parentId: string | null): Promise<boolean> => {
  fixedParentId.value = parentId;
  isEdit.value = false;
  editingId.value = '';
  reset();
  await loadTree();
  return dialog.value!.open();
};

const edit = async (id: string): Promise<boolean> => {
  const detail = (await DepartmentService.get({ path: { id } })).data?.data as DepartmentDetail | undefined;
  fixedParentId.value = null;
  isEdit.value = true;
  editingId.value = id;
  reset();
  Object.assign(form, {
    name: detail?.name ?? '',
    parentId: detail?.parentId ?? null,
    sort: detail?.sort ?? 0,
    areaCode: detail?.areaCode ?? '',
    isActive: detail?.isActive ?? true
  });
  await loadTree();
  return dialog.value!.open();
};

const submit = async () => {
  await formRef.value?.validate();
  const body = {
    name: form.name.trim(),
    parentId: form.parentId || null,
    sort: form.sort,
    areaCode: form.areaCode.trim() || null,
    isActive: form.isActive
  };
  if (isEdit.value) {
    await DepartmentService.update({ path: { id: editingId.value }, body });
    ElMessage.success('已保存');
    emit('saved', form.parentId);
  } else {
    await DepartmentService.create({ body: { name: body.name, parentId: body.parentId ?? undefined, sort: body.sort, areaCode: body.areaCode ?? undefined } });
    ElMessage.success('已创建');
    emit('saved', form.parentId);
  }
};

defineExpose({ create, edit });
</script>
