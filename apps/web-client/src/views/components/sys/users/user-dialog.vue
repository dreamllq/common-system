<template>
  <FormDialog
    ref='dialog'
    :title='isEdit ? "编辑用户" : "创建用户"'
    size='md'
    :confirm-text='isEdit ? "保存" : "创建"'
    @confirm='submit'>
    <el-form
      ref='formRef'
      :model='form'
      :rules='rules'
      label-width='var(--layout-form-label-width)'
      @submit.prevent>
      <FormSection
        title='基本信息'
        :columns='2'>
        <el-form-item
          label='账号类型'
          class='is-full'>
          <el-radio-group v-model='form.kind'>
            <el-radio value='staff'>
              员工
            </el-radio>
            <el-radio value='customer'>
              客户
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item
          label='用户名'
          prop='username'>
          <el-input
            v-model='form.username'
            maxlength='64'
            placeholder='登录用的账号' />
        </el-form-item>
        <el-form-item
          label='昵称'
          prop='nickName'>
          <el-input
            v-model='form.nickName'
            maxlength='64'
            placeholder='列表里显示的名字' />
        </el-form-item>
        <el-form-item
          label='手机号'
          prop='mobile'>
          <el-input
            v-model='form.mobile'
            maxlength='11'
            placeholder='可选' />
        </el-form-item>
        <el-form-item label='头像'>
          <biz-single-upload
            :model-value='avatar'
            @update:file-id='form.headimg = $event' />
        </el-form-item>
      </FormSection>
      <FormSection
        title='组织与权限'
        :columns='2'
        divided>
        <el-form-item
          v-if='canAssignDepartment'
          label='部门'
          prop='deptId'>
          <biz-dept-select v-model='form.deptId' />
        </el-form-item>
        <el-form-item label='角色'>
          <role-select
            v-model='form.roleIds'
            multiple />
        </el-form-item>
        <el-form-item
          v-if='canAssignSystems'
          label='可登录系统'
          class='is-full'>
          <biz-system-select
            v-model='form.systemCodes'
            multiple />
        </el-form-item>
      </FormSection>
      <FormSection
        v-if='!isEdit'
        title='安全'
        :columns='2'
        divided>
        <el-form-item
          label='密码'
          prop='password'>
          <el-input
            v-model='form.password'
            type='password'
            show-password
            autocomplete='new-password'
            placeholder='至少 8 位，含大写、小写、数字、符号中的 3 类' />
        </el-form-item>
        <el-form-item class='is-full'>
          <el-checkbox v-model='form.mustChangePassword'>
            首次登录须修改密码
          </el-checkbox>
        </el-form-item>
      </FormSection>
    </el-form>
  </FormDialog>
</template>

<script setup lang='ts'>
import { computed, reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { FormDialog, FormSection } from '@/components/ui';
import { UsersService, type File, type User } from '@/services/api';
import { meetsPasswordPolicy } from '@/services/password-policy';
import { checkPermission } from '@/services/permission';
import RoleSelect from '@/views/components/sys/roles/role-select.vue';
import BizSingleUpload from '@/views/components/common/single-upload.vue';
import BizDeptSelect from '@/views/components/sys/department/dept-select.vue';
import BizSystemSelect from '@/views/components/sys/system/system-select.vue';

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

const emit = defineEmits<{ saved: [] }>();

const dialog = ref<InstanceType<typeof FormDialog>>();
const formRef = ref<FormInstance>();
const isEdit = ref(false);
const editingId = ref('');

const defaults = (): UserForm => ({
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

const form = reactive<UserForm>(defaults());

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { pattern: /^[A-Za-z0-9][A-Za-z0-9_.@-]{1,63}$/, message: '2–64 位，以字母或数字开头，可用字母、数字和 _ . @ -', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) =>
        callback(meetsPasswordPolicy(value ?? '') ? undefined : new Error('至少 8 位，且包含大写字母、小写字母、数字、符号中的 3 类')),
      trigger: 'blur'
    }
  ],
  mobile: [{ pattern: /^1\d{10}$/, message: '请输入 11 位手机号', trigger: 'blur' }]
};

const avatar = computed<File | undefined>(() => (form.headimg ? ({ id: form.headimg, ext: 'png' } as unknown as File) : undefined));

const canAssignDepartment = checkPermission('department_read');
const canAssignSystems = checkPermission('system_read');

const reset = () => Object.assign(form, defaults());

const create = (): Promise<boolean> => {
  reset();
  isEdit.value = false;
  editingId.value = '';
  return dialog.value!.open();
};

const edit = async (id: string): Promise<boolean> => {
  const user = (await UsersService.get({ path: { id } })).data?.data as User | undefined;
  reset();
  isEdit.value = true;
  editingId.value = id;
  Object.assign(form, {
    kind: user?.kind === 'customer' ? 'customer' : 'staff',
    username: user?.username ?? '',
    nickName: user?.nickName ?? '',
    mobile: user?.mobile ?? '',
    headimg: user?.headimg ?? '',
    deptId: user?.deptId || null,
    roleIds: (user?.roles ?? []).map(role => role.id),
    systemCodes: (user?.systems ?? []).map(system => system.code)
  });
  return dialog.value!.open();
};

const submit = async () => {
  await formRef.value?.validate();
  const body = {
    kind: form.kind,
    username: form.username.trim(),
    nickName: form.nickName.trim(),
    mobile: form.mobile.trim(),
    headimg: form.headimg,
    deptId: form.deptId || undefined,
    roleIds: form.roleIds,
    systemCodes: canAssignSystems ? form.systemCodes : undefined
  };
  if (isEdit.value) {
    await UsersService.update({ path: { id: editingId.value }, body });
    ElMessage.success('已保存');
  } else {
    await UsersService.create({
      body: { ...body, password: form.password, mustChangePassword: form.mustChangePassword }
    });
    ElMessage.success('已创建');
  }
  emit('saved');
};

defineExpose({ create, edit });
</script>
