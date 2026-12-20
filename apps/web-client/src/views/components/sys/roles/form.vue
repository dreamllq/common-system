<template>
  <el-form
    ref='formRef'
    :model='form'
    label-position='top'
    :rules='rules'>
    <el-form-item
      label='角色名称'
      prop='name'>
      <el-input
        v-model='form.name'
        placeholder='请输入角色名称'
        :disabled='disabledKeys.includes("name")' />
    </el-form-item>
    <el-form-item
      label='角色描述'
      prop='desc'>
      <el-input
        v-model='form.desc'
        placeholder='请输入角色描述'
        type='textarea' />
    </el-form-item>
    <el-form-item
      label='资源'
      prop='resourceIds'>
      <resource-select
        v-model='form.resourceIds'
        multiple />
    </el-form-item>

    <el-form-item
      v-if='canPickSystem'
      label='所属系统'>
      <biz-system-select
        v-model='form.system'
        clearable
        placeholder='缺省为控制台；清空表示对所有系统生效' />
    </el-form-item>

    <el-form-item label='数据范围'>
      <biz-scope-fields v-model='form.scope' />
      <div class='hint'>
        决定这个角色能看到的业务数据。已接入：用户管理、商城订单列表、数据分析的数据管理；没有接入的接口不受它影响，默认能看全部。
      </div>
    </el-form-item>

    <el-form-item label='访问条件'>
      <el-collapse v-model='opened'>
        <el-collapse-item
          title='访问时段'
          name='time'>
          <biz-time-windows v-model='form.windows' />
          <div class='hint'>
            不添加时段表示不限制；结束时间早于开始时间表示跨夜；不勾选星期表示每天。
          </div>
        </el-collapse-item>
        <el-collapse-item
          title='来源网络'
          name='ip'>
          <biz-ip-editor v-model='form.networks' />
        </el-collapse-item>
      </el-collapse>
    </el-form-item>

    <el-form-item label='单独规则'>
      <div class='hint'>
        给某个权限单独放宽或收紧条件和数据范围：时段、网络可以选“继承角色 / 不限制 / 单独设置”，没写的维度沿用角色级的设置。
      </div>
      <biz-rules-editor
        v-model='form.rules'
        :permissions='selectedPermissions'
        :role-conditions='builtConditions'
        :role-scope='builtScope' />
    </el-form-item>
  </el-form>
</template>

<script setup lang='ts'>
import { computed, onBeforeMount, reactive, ref } from 'vue';
import { cloneDeep } from 'lodash';
import type { FormInstance, FormRules } from 'element-plus';
import { ResourcesService, type Resource } from '@/services/api';
import { type Conditions, type DataScope, type GrantRule, type TimeWindow } from '@/services/authz-model';
import ResourceSelect from '@/views/components/sys/resources/resource-select.vue';
import BizSystemSelect from '@/views/components/sys/system/system-select.vue';
import { checkPermission } from '@/services/permission';
import BizScopeFields from './scope-fields.vue';
import BizTimeWindows from './time-windows-editor.vue';
import BizIpEditor from './ip-editor.vue';
import BizRulesEditor from './rules-editor.vue';

type RoleDefaultData = {
  id?: string;
  name?: string;
  desc?: string;
  resourceIds?: string[];
  conditions?: Conditions | null;
  scope?: DataScope | null;
  rules?: GrantRule[];
};

const props = defineProps({
  defaultData: {
    type: Object as () => RoleDefaultData,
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
  name: '',
  desc: '',
  resourceIds: [] as string[],
  scope: { dept: 'all' } as DataScope,
  windows: [] as TimeWindow[],
  networks: { allow: [], deny: [] } as { allow: string[]; deny: string[] },
  rules: [] as GrantRule[],
  system: null as string | null
});

const rules = reactive<FormRules>({
  name: [{ required: true, message: '请输入角色名称' }]
});

const formRef = ref<FormInstance>();
const opened = ref<string[]>([]);
const resources = ref<Resource[]>([]);

const selectedPermissions = computed(() => resources.value.filter(resource => form.resourceIds.includes(resource.id)));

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

const canPickSystem = checkPermission('system_read');

const systemCode = (value: unknown): string | null =>
  value && typeof value === 'object' && 'code' in (value as Record<string, unknown>) ? String((value as { code: string }).code) : null;

const builtScope = computed<DataScope | null>(() => (form.scope.dept === 'all' ? null : form.scope));

onBeforeMount(async () => {
  const data = props.defaultData;
  form.name = data.name || '';
  form.desc = data.desc || '';
  form.resourceIds = data.resourceIds || [];
  form.scope = data.scope ? { ...data.scope } : { dept: 'all' };
  form.windows = data.conditions?.time ? data.conditions.time.windows : [];
  form.networks = { allow: data.conditions?.ip?.allow ?? [], deny: data.conditions?.ip?.deny ?? [] };
  form.rules = cloneDeep(data.rules ?? []);
  form.system = systemCode((data as { system?: unknown }).system) ?? 'console';
  if (form.windows.length > 0 || form.rules.length > 0) {
    opened.value = ['time'];
  }
  const res = await ResourcesService.getAll();
  resources.value = res.data?.data ?? [];
});

const getData = async () => {
  const valid = await formRef.value?.validate();
  if (!valid) {
    return undefined;
  }
  return {
    name: form.name,
    desc: form.desc,
    resourceIds: cloneDeep(form.resourceIds),
    conditions: builtConditions.value,
    scope: builtScope.value,
    rules: cloneDeep(form.rules),
    system: canPickSystem ? form.system : undefined
  };
};

defineExpose({ getData });
</script>

<style scoped>
.hint {
  width: 100%;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}
</style>
