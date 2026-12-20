<template>
  <el-dialog
    v-model='dialogVisible'
    title='创建'
    class='scroll-body'
    width='760px'
    top='5vh'
    @closed='onClosed'>
    <biz-form
      v-if='dialogVisible'
      ref='formRef' />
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

<script setup lang='ts'>
import { ref } from 'vue';
import Deferred from 'simple-deferred2';
import { ElMessage } from 'element-plus';
import { RolesService } from '@/services/api';
import { type Conditions, type DataScope, type GrantRule } from '@/services/authz-model';
import BizForm from './form.vue';

type RoleFormData = {
  name: string;
  desc: string;
  resourceIds: string[];
  conditions: Conditions | null;
  scope: DataScope | null;
  rules: GrantRule[];
  system?: string | null;
};

const dialogVisible = ref(false);
const formRef = ref<{ getData: () => Promise<RoleFormData | undefined> }>();
let deferred: Deferred<void> | null = null;
let success = false;

const onSubmit = async () => {
  const data = await formRef.value?.getData();
  if (!data) {
    return;
  }
  await RolesService.create({
    body: {
      name: data.name,
      desc: data.desc,
      resourceIds: data.resourceIds,
      conditions: data.conditions,
      scope: data.scope,
      rules: data.rules,
      system: data.system
    }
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

const create = (): Promise<void> => {
  success = false;
  deferred = new Deferred<void>();
  dialogVisible.value = true;
  return deferred.promise;
};

defineExpose({ create });
</script>
