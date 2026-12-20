<template>
  <el-dialog
    v-model='dialogVisible'
    :title='title'
    width='640px'
    @closed='onClosed'>
    <el-form
      ref='formRef'
      :model='form'
      label-position='top'
      :rules='rules'>
      <el-form-item
        label='权限'
        prop='resourceKey'>
        <el-select
          v-model='form.resourceKey'
          :disabled='editing !== null'
          filterable
          style='width: 100%;'>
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
        <div
          v-if='form.time === "custom"'
          class='dimension'>
          <biz-time-windows v-model='form.windows' />
        </div>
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
        <div
          v-if='form.ip === "custom"'
          class='dimension'>
          <biz-ip-editor v-model='form.networks' />
        </div>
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
        <div
          v-if='form.scopeMode === "custom"'
          class='dimension'>
          <biz-scope-fields v-model='form.scope' />
        </div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click='dialogVisible = false'>
        取消
      </el-button>
      <el-button
        type='primary'
        @click='onSubmit'>
        确认
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import Deferred from 'simple-deferred2';
import type { Resource } from '@/services/api';
import { type Conditions, type DataScope, type GrantRule, type IpCondition, type TimeWindow } from '@/services/authz-model';
import BizTimeWindows from './time-windows-editor.vue';
import BizIpEditor from './ip-editor.vue';
import BizScopeFields from './scope-fields.vue';

type Choice = 'inherit' | 'none' | 'custom';

const props = defineProps<{
  permissions: Resource[];
  roleConditions?: Conditions | null;
}>();

const dialogVisible = ref(false);
const formRef = ref<FormInstance>();
let deferred: Deferred<GrantRule> | null = null;
let success = false;

const title = computed(() => (editing.value ? '编辑授权规则' : '添加授权规则'));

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

const rules = reactive<FormRules>({
  resourceKey: [{ required: true, message: '请选择权限' }]
});

const load = (rule: GrantRule) => {
  form.resourceKey = rule.resourceKey;
  form.time = rule.conditions && Object.prototype.hasOwnProperty.call(rule.conditions, 'time') ? (rule.conditions.time ? 'custom' : 'none') : 'inherit';
  form.windows = rule.conditions?.time ? rule.conditions.time.windows : [];
  form.ip = rule.conditions && Object.prototype.hasOwnProperty.call(rule.conditions, 'ip') ? (rule.conditions.ip ? 'custom' : 'none') : 'inherit';
  form.networks = { allow: rule.conditions?.ip?.allow ?? [], deny: rule.conditions?.ip?.deny ?? [] };
  form.scopeMode = rule.scope ? 'custom' : 'inherit';
  form.scope = rule.scope ?? { dept: 'all' };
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

const onSubmit = async () => {
  const valid = await formRef.value?.validate();
  if (!valid) {
    return;
  }
  if (form.time === 'custom' && form.windows.length === 0) {
    ElMessage.warning('请至少添加一个允许访问的时段');
    return;
  }
  if (form.scopeMode === 'custom' && form.scope.dept === 'custom' && (form.scope.deptIds ?? []).length === 0) {
    ElMessage.warning('自定义数据范围至少选择一个部门');
    return;
  }
  success = true;
  dialogVisible.value = false;
};

const onClosed = () => {
  if (success) {
    deferred?.resolve?.(collect());
  } else {
    deferred?.reject?.();
  }
  deferred = null;
};

const open = (options: { rule?: GrantRule; taken: string[] }): Promise<GrantRule> => {
  success = false;
  editing.value = options.rule ?? null;
  taken.value = options.taken;
  Object.assign(form, empty());
  if (options.rule) {
    load(options.rule);
  }
  deferred = new Deferred<GrantRule>();
  dialogVisible.value = true;
  return deferred.promise;
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
.dimension {
  width: 100%;
  margin-top: 8px;
}
</style>
