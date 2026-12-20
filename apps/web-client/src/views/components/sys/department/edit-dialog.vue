<template>
  <el-dialog
    v-model='dialogVisible'
    title='编辑部门'
    width='500px'
    @closed='onClosed'>
    <biz-form
      v-if='dialogVisible === true && loadingDataFlag === false'
      ref='formRef'
      :default-data='editDefaultData'
      :exclude-id='editDefaultData.id' />
    <div
      v-else
      v-loading='true'
      style='height: 50px;' />
    <template #footer>
      <span class='dialog-footer'>
        <el-button @click='dialogVisible = false'>
          取消
        </el-button>
        <el-button
          type='primary'
          @click='onSubmit'>
          确认
        </el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import BizForm from './form.vue';
import Deferred from 'simple-deferred2';
import { ElMessage } from 'element-plus';
import { DepartmentService } from '@/services/api';

const dialogVisible = ref(false);
const formRef = ref();
let deferred: Deferred<void> | null = null;
let success = false;

const onSubmit = async () => {
  const data = await formRef.value.getData();
  if (!data) {
    return;
  }
  await DepartmentService.update({
    path: { id: editDefaultData.value.id },
    body: data
  });
  success = true;
  dialogVisible.value = false;
  ElMessage.success('编辑成功');
};

const onClosed = () => {
  if (success) {
    deferred?.resolve?.(undefined);
  } else {
    deferred?.reject?.();
  }
  deferred = null;
};

type EditData = { id: string; name: string; parentId: string | null; sort: number; areaCode: string | null; isActive: boolean };

const editDefaultData = ref<EditData>({ id: '', name: '', parentId: null, sort: 0, areaCode: null, isActive: true });
const loadingDataFlag = ref(false);

const edit = async ({ id }: { id: string }) => {
  success = false;
  loadingDataFlag.value = true;
  deferred = new Deferred();
  dialogVisible.value = true;

  const res = await DepartmentService.get({ path: { id } });
  const department = res.data?.data;
  editDefaultData.value = {
    id,
    name: department?.name ?? '',
    parentId: department?.parent?.id ?? null,
    sort: department?.sort ?? 0,
    areaCode: department?.areaCode ?? null,
    isActive: department?.isActive ?? true
  };
  loadingDataFlag.value = false;
  return deferred.promise;
};

defineExpose({ edit });
</script>
