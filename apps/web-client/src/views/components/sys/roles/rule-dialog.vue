<template>
  <FormDialog
    ref='dialog'
    :title='editing ? "编辑规则" : "添加规则"'
    size='md'
    @confirm='submit'>
    <el-form
      ref='formRef'
      :model='form'
      :rules='rules'
      label-width='var(--layout-form-label-width)'
      @submit.prevent>
      <el-form-item
        label='权限'
        prop='resourceKey'>
        <el-select
          v-model='form.resourceKey'
          :disabled='editing'
          filterable
          placeholder='选择这个角色拥有的一个权限'>
          <el-option
            v-for='permission in available'
            :key='permission.key'
            :value='permission.key'
            :label='optionLabel(permission)' />
        </el-select>
      </el-form-item>
      <el-form-item label='访问时段'>
        <el-radio-group v-model='form.time'>
          <el-radio value='inherit'>
            继承角色
          </el-radio>
          <el-radio value='none'>
            不限制
          </el-radio>
          <el-radio value='custom'>
            单独设置
          </el-radio>
        </el-radio-group>
        <biz-time-windows
          v-if='form.time === "custom"'
          v-model='form.windows'
          class='rule-dialog__editor' />
      </el-form-item>
      <el-form-item label='来源网络'>
        <el-radio-group v-model='form.ip'>
          <el-radio value='inherit'>
            继承角色
          </el-radio>
          <el-radio value='none'>
            不限制
          </el-radio>
          <el-radio value='custom'>
            单独设置
          </el-radio>
        </el-radio-group>
        <template v-if='form.ip === "custom"'>
          <el-input
            v-model='allowLines'
            type='textarea'
            :rows='2'
            class='rule-dialog__editor ui-text-mono'
            placeholder='允许的地址或网段，每行一个；留空表示不限制' />
          <el-input
            v-model='denyLines'
            type='textarea'
            :rows='2'
            class='rule-dialog__editor ui-text-mono'
            placeholder='禁止的地址或网段，每行一个；优先于允许的地址' />
        </template>
      </el-form-item>
      <el-form-item label='数据范围'>
        <el-radio-group v-model='form.scopeMode'>
          <el-radio value='inherit'>
            继承角色
          </el-radio>
          <el-radio value='custom'>
            单独设置
          </el-radio>
        </el-radio-group>
        <biz-scope-fields
          v-if='form.scopeMode === "custom"'
          v-model='form.scope'
          class='rule-dialog__editor' />
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { FormDialog } from '@/components/ui';
import type { Resource } from '@/services/api';
import {
  linesToNetworks,
  networksToLines,
  type Conditions,
  type DataScope,
  type GrantRule,
  type IpCondition,
  type TimeWindow
} from '@/services/authz-model';
import BizTimeWindows from './time-windows-editor.vue';
import BizScopeFields from './scope-fields.vue';

type Choice = 'inherit' | 'none' | 'custom';

const props = defineProps<{
  permissions: Resource[];
}>();

const dialog = ref<InstanceType<typeof FormDialog>>();
const formRef = ref<FormInstance>();

const empty = () =>
  reactive({
    resourceKey: '',
    time: 'inherit' as Choice,
    windows: [] as TimeWindow[],
    ip: 'inherit' as Choice,
    networks: { allow: [], deny: [] } as IpCondition,
    scopeMode: 'inherit' as Choice,
    scope: { dept: 'all' } as DataScope
  });

const form = empty();
const editing = ref<GrantRule | null>(null);
const taken = ref<string[]>([]);

const optionLabel = (permission: Resource): string => `${permission.name}（${permission.key}）`;

const available = computed(() =>
  props.permissions.filter(permission => editing.value?.resourceKey === permission.key || !taken.value.includes(permission.key))
);

const rules: FormRules = {
  resourceKey: [{ required: true, message: '请选择权限', trigger: 'change' }]
};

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

const load = (rule: GrantRule) => {
  const conditions = (rule.conditions ?? {}) as Conditions;
  form.resourceKey = rule.resourceKey;
  form.time = Object.prototype.hasOwnProperty.call(conditions, 'time') ? (conditions.time ? 'custom' : 'none') : 'inherit';
  form.windows = conditions.time ? conditions.time.windows : [];
  form.ip = Object.prototype.hasOwnProperty.call(conditions, 'ip') ? (conditions.ip ? 'custom' : 'none') : 'inherit';
  form.networks = { allow: [...(conditions.ip?.allow ?? [])], deny: [...(conditions.ip?.deny ?? [])] };
  form.scopeMode = rule.scope ? 'custom' : 'inherit';
  form.scope = rule.scope ? { ...rule.scope } : { dept: 'all' };
};

const collect = (): GrantRule => {
  const conditions: Conditions = {};
  if (form.time !== 'inherit') {
    conditions.time = form.time === 'none' ? null : { windows: form.windows };
  }
  if (form.ip !== 'inherit') {
    conditions.ip = form.ip === 'none' ? null : form.networks;
  }
  const rule: GrantRule = { resourceKey: form.resourceKey };
  if (Object.keys(conditions).length > 0) {
    rule.conditions = conditions;
  }
  if (form.scopeMode === 'custom') {
    rule.scope = form.scope;
  }
  return rule;
};

let result: GrantRule | null = null;

const submit = async () => {
  await formRef.value?.validate();
  if (form.time === 'custom' && form.windows.length === 0) {
    ElMessage.warning('请至少添加一个允许访问的时段');
    return false;
  }
  if (form.scopeMode === 'custom' && form.scope.dept === 'custom' && (form.scope.deptIds ?? []).length === 0) {
    ElMessage.warning('自定义数据范围至少选择一个部门');
    return false;
  }
  result = collect();
};

/** Resolves with the rule, or `null` when the user cancels. */
const open = async (options: { rule?: GrantRule; taken: string[] }): Promise<GrantRule | null> => {
  editing.value = options.rule ?? null;
  taken.value = options.taken;
  Object.assign(form, empty());
  result = null;
  if (options.rule) {
    load(options.rule);
  }
  const saved = await dialog.value!.open();
  return saved ? result : null;
};

defineExpose({ open });
</script>

<style lang='scss' scoped>
.rule-dialog__editor {
  width: 100%;
  margin-top: var(--space-3);
}
</style>
