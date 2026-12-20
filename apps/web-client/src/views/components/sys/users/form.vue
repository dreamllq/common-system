<template>
  <el-form
    ref='formRef'
    :model='form'
    label-position='top'
    :rules='rules'>
    <el-form-item
      label='账号类型'
      prop='kind'>
      <el-radio-group v-model='form.kind'>
        <el-radio value='staff'>
          员工
        </el-radio>
        <el-radio value='customer'>
          客户
        </el-radio>
      </el-radio-group>
    </el-form-item>
    <el-form-item label='用户名' prop='username'>
      <el-input v-model='form.username' placeholder='请输入用户名' />
    </el-form-item>
    <el-form-item
      v-if='!hiddenKeys.includes("password")'
      label='密码'
      prop='password'>
      <el-input
        v-model='form.password'
        type='password'
        show-password
        autocomplete='new-password'
        placeholder='请输入密码' />
    </el-form-item>
    <el-form-item
      v-if='!hiddenKeys.includes("password")'
      prop='mustChangePassword'>
      <el-checkbox v-model='form.mustChangePassword'>
        首次登录须修改密码
      </el-checkbox>
    </el-form-item>
    <el-form-item
      v-if='canAssignSystems'
      label='可登录系统'
      prop='systemCodes'>
      <biz-system-select
        v-model='form.systemCodes'
        multiple />
    </el-form-item>
    <el-form-item
      v-if='canAssignDepartment'
      label='部门'
      prop='deptId'>
      <biz-dept-select v-model='form.deptId' />
    </el-form-item>
    <el-form-item label='昵称' prop='nickName'>
      <el-input v-model='form.nickName' placeholder='请输入昵称' />
    </el-form-item>
    <el-form-item label='手机号' prop='mobile'>
      <el-input v-model='form.mobile' placeholder='请输入手机号' />
    </el-form-item>
    <el-form-item label='头像' prop='headimg'>
      <biz-single-upload v-model='form.headimg' />
    </el-form-item>

    <el-form-item label='角色' prop='roleIds'>
      <role-select v-model='form.roleIds' multiple />
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
import { reactive, ref, onBeforeMount } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import RoleSelect from '@/views/components/sys/roles/role-select.vue';
import { cloneDeep } from 'lodash';
import BizSingleUpload from '@/views/components/common/single-upload.vue';
import BizDeptSelect from '@/views/components/sys/department/dept-select.vue';
import BizSystemSelect from '@/views/components/sys/system/system-select.vue';
import { checkPermission } from '@/services/permission';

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
  }
});

type UserForm = {
  kind: 'staff' | 'customer';
  username: string;
  password: string;
  mustChangePassword: boolean;
  deptId: string | null;
  roleIds: string[];
  nickName: string;
  mobile: string;
  headimg: string;
  systemCodes: string[];
};

const form = reactive<UserForm>({
  kind: 'staff',
  username: '',
  password: '',
  mustChangePassword: true,
  deptId: null,
  roleIds: [],
  nickName: '',
  mobile: '',
  headimg: '',
  systemCodes: []
});

const rules = reactive<FormRules>({});

const canAssignDepartment = checkPermission('department_read');
const canAssignSystems = checkPermission('system_read');

onBeforeMount(() => {
  form.kind = props.defaultData?.kind === 'customer' ? 'customer' : 'staff';
  form.username = props.defaultData?.username || '';
  form.nickName = props.defaultData?.nickName || '';
  form.roleIds = props.defaultData?.roleIds || [];
  form.mobile = props.defaultData?.mobile || '';
  form.headimg = props.defaultData?.headimg || '';
  form.deptId = props.defaultData?.deptId || null;
  form.systemCodes = (props.defaultData?.systems ?? []).map((system: { code: string }) => system.code);
});

const formRef = ref<FormInstance>();

const getData = async () => {
  const valid = await formRef.value?.validate();
  if (valid) {
    return {
      kind: form.kind,
      username: form.username,
      nickName: form.nickName,
      password: form.password,
      mustChangePassword: form.mustChangePassword,
      deptId: form.deptId,
      roleIds: cloneDeep(form.roleIds),
      mobile: form.mobile,
      headimg: form.headimg,
      systemCodes: canAssignSystems ? cloneDeep(form.systemCodes) : undefined
    };
  }
};

defineExpose({ getData });
</script>

<style scoped>

</style>