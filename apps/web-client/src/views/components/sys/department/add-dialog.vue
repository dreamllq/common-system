<template>
  <el-dialog
    v-model='dialogVisible'
    :title='title'
    width='500px'
    @closed='onClosed'>
    <biz-form
      v-if='dialogVisible'
      ref='formRef'
      :default-data='{ parentId }'
      :hidden-keys='["isActive"]' />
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
import { computed, ref } from 'vue';
import BizForm from './form.vue';
import Deferred from 'simple-deferred2';
import { ElMessage } from 'element-plus';
import { DepartmentService } from '@/services/api';

const parentId = ref<string | null>(null);
const dialogVisible = ref(false);
const formRef = ref();
let deferred: Deferred<void> | null = null;
let success = false;

const title = computed(() => (parentId.value ? '创建下级部门' : '创建根部门'));

const onSubmit = async () => {
  const data = await formRef.value.getData();
  if (!data) {
    return;
  }
  await DepartmentService.create({
    body: { name: data.name, parentId: data.parentId ?? undefined, sort: data.sort, areaCode: data.areaCode ?? undefined }
  });
  success = true;
  dialogVisible.value = false;
  ElMessage.success('创建成功');
};

const onClosed = () => {
  if (success) {
    deferred?.resolve?.(undefined);
  } else {
    deferred?.reject?.();
  }
  deferred = null;
};

const create = (id: string | null = null) => {
  parentId.value = id;
  success = false;
  deferred = new Deferred();
  dialogVisible.value = true;
  return deferred.promise;
};

defineExpose({ create });
</script>
