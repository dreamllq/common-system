<template>
  <el-dialog
    v-model='dialogVisible'
    title='编辑'
    class='scroll-body'
    width='760px'
    top='5vh'
    @closed='onClosed'>
    <biz-form
      v-if='dialogVisible === true && loadingDataFlag === false'
      ref='formRef'
      :default-data='editDefaultData'
      :disabled-keys='["name"]' />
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

<script setup lang='ts'>
import { ref } from 'vue';
import Deferred from 'simple-deferred2';
import { ElMessage } from 'element-plus';
import { RolesService, type Role } from '@/services/api';
import { type Conditions, type DataScope, type GrantRule } from '@/services/authz-model';
import BizForm from './form.vue';

type RoleDefaultData = {
  id: string;
  name: string;
  desc: string;
  resourceIds: string[];
  conditions: Conditions | null;
  scope: DataScope | null;
  rules: GrantRule[];
  system: unknown;
};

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

const toRule = (rule: NonNullable<Role['rules']>[number]): GrantRule => {
  const mapped: GrantRule = { resourceKey: rule.resource.key };
  if (rule.conditions) {
    mapped.conditions = rule.conditions as Conditions;
  }
  if (rule.scope) {
    mapped.scope = rule.scope as DataScope;
  }
  return mapped;
};

const onSubmit = async () => {
  const data = await formRef.value?.getData();
  if (!data) {
    return;
  }
  await RolesService.update({
    path: { id: editDefaultData.value.id },
    body: {
      resourceIds: data.resourceIds,
      desc: data.desc,
      conditions: data.conditions,
      scope: data.scope,
      rules: data.rules,
      system: data.system
    }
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

const editDefaultData = ref<RoleDefaultData>({
  id: '',
  name: '',
  desc: '',
  resourceIds: [],
  conditions: null,
  scope: null,
  rules: [],
  system: null,
});
const loadingDataFlag = ref(false);

const edit = async ({ id }: { id: string }): Promise<void> => {
  success = false;
  loadingDataFlag.value = true;
  editDefaultData.value.id = id;
  deferred = new Deferred<void>();
  dialogVisible.value = true;

  const role: Role = (await RolesService.get({ path: { id } })).data?.data;
  editDefaultData.value = {
    id,
    name: role.name,
    desc: role.desc,
    resourceIds: (role.resources ?? []).map(item => item.id),
    conditions: (role.conditions as Conditions | null | undefined) ?? null,
    scope: (role.scope as unknown as DataScope | null | undefined) ?? null,
    rules: (role.rules ?? []).map(toRule),
    system: role.system ?? null,
  };
  loadingDataFlag.value = false;
  return deferred.promise;
};

defineExpose({ edit });
</script>
