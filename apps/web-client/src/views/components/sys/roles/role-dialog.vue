<template>
  <FormDialog
    ref='dialog'
    :title='isEdit ? "编辑角色" : "创建角色"'
    size='lg'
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
          label='角色名称'
          prop='name'>
          <el-input
            v-model='form.name'
            maxlength='64'
            :disabled='isEdit'
            placeholder='例如：运营审核员' />
        </el-form-item>
        <el-form-item
          v-if='canPickSystem'
          label='所属系统'>
          <biz-system-select
            v-model='form.system'
            clearable
            placeholder='留空表示对所有系统生效' />
        </el-form-item>
        <el-form-item
          label='角色描述'
          class='is-full'>
          <el-input
            v-model='form.desc'
            type='textarea'
            :rows='2'
            maxlength='200'
            show-word-limit
            placeholder='这个角色负责什么' />
        </el-form-item>
        <el-form-item
          label='数据范围'
          class='is-full'>
          <biz-scope-fields v-model='form.scope' />
          <p class='form-help'>
            决定这个角色能看到的业务数据。已接入：用户管理、商城订单列表、数据分析的数据管理；没有接入的接口不受它影响，默认能看全部。
          </p>
        </el-form-item>
      </FormSection>
      <FormSection
        title='权限'
        description='角色拥有的权限。单独规则只能调整这里勾选的权限。'
        divided>
        <el-form-item label='资源'>
          <resource-select
            v-model='form.resourceIds'
            multiple />
        </el-form-item>
      </FormSection>
      <FormSection
        title='访问条件'
        description='对该角色的所有权限生效。不设置表示不限制。'
        divided>
        <el-form-item label='访问时段'>
          <biz-time-windows v-model='form.windows' />
          <p class='form-help'>
            结束时间早于开始时间表示跨夜；不勾选星期表示每天。按 Asia/Shanghai 判断。
          </p>
        </el-form-item>
        <el-form-item label='允许的地址'>
          <el-input
            v-model='allowLines'
            type='textarea'
            :rows='2'
            class='ui-text-mono'
            placeholder='每行一个地址或网段，例如 10.0.0.0/8；留空表示不限制' />
        </el-form-item>
        <el-form-item label='禁止的地址'>
          <el-input
            v-model='denyLines'
            type='textarea'
            :rows='2'
            class='ui-text-mono'
            placeholder='每行一个；优先于允许的地址' />
        </el-form-item>
      </FormSection>
      <FormSection
        title='单独规则'
        description='给某个权限单独放宽或收紧访问条件和数据范围；没写的维度沿用角色级的设置。'
        divided>
        <el-form-item>
          <biz-rules-editor
            v-model='form.rules'
            :permissions='selectedPermissions'
            :role-conditions='builtConditions'
            :role-scope='builtScope' />
        </el-form-item>
      </FormSection>
    </el-form>
  </FormDialog>
</template>

<script setup lang='ts'>
import { computed, reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { FormDialog, FormSection } from '@/components/ui';
import { ResourcesService, RolesService, type Resource, type Role } from '@/services/api';
import { linesToNetworks, networksToLines, type Conditions, type DataScope, type GrantRule, type TimeWindow } from '@/services/authz-model';
import { checkPermission } from '@/services/permission';
import ResourceSelect from '@/views/components/sys/resources/resource-select.vue';
import BizSystemSelect from '@/views/components/sys/system/system-select.vue';
import BizScopeFields from './scope-fields.vue';
import BizTimeWindows from './time-windows-editor.vue';
import BizRulesEditor from './rules-editor.vue';

type RuleRecord = { resource: { key: string }; conditions?: Conditions | null; scope?: DataScope | null };

const emit = defineEmits<{ saved: [] }>();

const dialog = ref<InstanceType<typeof FormDialog>>();
const formRef = ref<FormInstance>();
const isEdit = ref(false);
const editingId = ref('');
const resources = ref<Resource[]>([]);

const defaults = () => ({
  name: '',
  desc: '',
  resourceIds: [] as string[],
  scope: { dept: 'all' } as DataScope,
  windows: [] as TimeWindow[],
  networks: { allow: [] as string[], deny: [] as string[] },
  rules: [] as GrantRule[],
  system: null as string | null
});

const form = reactive(defaults());

const rules: FormRules = {
  name: [{ required: true, message: '请输入角色名称', trigger: 'blur' }],
  resourceIds: [{ type: 'array', required: true, message: '请至少选择一个权限', trigger: 'change' }]
};

const canPickSystem = checkPermission('system_read');

const selectedPermissions = computed(() => resources.value.filter(resource => form.resourceIds.includes(resource.id)));

const allowLines = computed({
  get: () => networksToLines(form.networks.allow),
  set: (value: string) => {
    form.networks.allow = linesToNetworks(value);
  }
});

const denyLines = computed({
  get: () => networksToLines(form.networks.deny),
  set: (value: string) => {
    form.networks.deny = linesToNetworks(value);
  }
});

const builtConditions = computed<Conditions | null>(() => {
  const conditions: Conditions = {};
  if (form.windows.length > 0) {
    conditions.time = { windows: form.windows };
  }
  if (form.networks.allow.length > 0 || form.networks.deny.length > 0) {
    conditions.ip = form.networks;
  }
  return Object.keys(conditions).length > 0 ? conditions : null;
});

const builtScope = computed<DataScope | null>(() => (form.scope.dept === 'all' ? null : form.scope));

const systemCode = (value: unknown): string | null =>
  value && typeof value === 'object' && 'code' in (value as Record<string, unknown>) ? String((value as { code: string }).code) : null;

const reset = () => Object.assign(form, defaults());

const prepare = async () => {
  if (resources.value.length === 0) {
    resources.value = (await ResourcesService.getAll()).data?.data ?? [];
  }
};

const create = async (): Promise<boolean> => {
  await prepare();
  reset();
  isEdit.value = false;
  editingId.value = '';
  return dialog.value!.open();
};

const edit = async (id: string): Promise<boolean> => {
  const role = (await RolesService.get({ path: { id } })).data?.data as Role | undefined;
  await prepare();
  reset();
  isEdit.value = true;
  editingId.value = id;
  Object.assign(form, {
    name: role?.name ?? '',
    desc: role?.desc ?? '',
    resourceIds: (role?.resources ?? []).map(item => item.id),
    scope: role?.scope ? { ...(role.scope as unknown as DataScope) } : { dept: 'all' },
    windows: (role?.conditions as Conditions | null | undefined)?.time?.windows ?? [],
    networks: {
      allow: [...((role?.conditions as Conditions | null | undefined)?.ip?.allow ?? [])],
      deny: [...((role?.conditions as Conditions | null | undefined)?.ip?.deny ?? [])]
    },
    rules: ((role?.rules ?? []) as unknown as RuleRecord[]).map(rule => {
      const mapped: GrantRule = { resourceKey: rule.resource.key };
      if (rule.conditions) mapped.conditions = rule.conditions;
      if (rule.scope) mapped.scope = rule.scope;
      return mapped;
    }),
    system: systemCode(role?.system) ?? 'console'
  });
  return dialog.value!.open();
};

const submit = async () => {
  await formRef.value?.validate();
  const body = {
    name: form.name.trim(),
    desc: form.desc.trim(),
    resourceIds: form.resourceIds,
    conditions: builtConditions.value,
    scope: builtScope.value,
    rules: form.rules,
    system: canPickSystem ? form.system : undefined
  };
  if (isEdit.value) {
    await RolesService.update({ path: { id: editingId.value }, body });
    ElMessage.success('已保存');
  } else {
    await RolesService.create({ body });
    ElMessage.success('已创建');
  }
  emit('saved');
};

defineExpose({ create, edit });
</script>
