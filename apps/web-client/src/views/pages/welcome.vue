<template>
  <div class='dashboard'>
    <section class='dashboard__hero ui-card'>
      <div class='dashboard__greeting'>
        <p class='ui-text-muted'>
          {{ today }}
        </p>
        <h2>{{ greeting }}，{{ user?.nickName || user?.username || '用户' }}</h2>
        <p class='ui-text-secondary dashboard__lede'>
          这里是你的账号概览和常用入口。需要处理的安全事项会列在下方。
        </p>
      </div>
      <div class='dashboard__hero-actions'>
        <el-button
          v-if='needsPasswordChange'
          type='primary'
          @click='openPasswordChange'>
          修改密码
        </el-button>
        <el-button
          v-else
          type='primary'
          @click='go("account")'>
          账号绑定
        </el-button>
      </div>
    </section>

    <div class='dashboard__grid'>
      <PanelCard title='账号'>
        <dl class='facts'>
          <dt>类型</dt>
          <dd>
            <StatusTag :tone='user?.kind === "staff" ? "brand" : "neutral"'>
              {{ user?.kind === 'staff' ? '员工' : '客户' }}
            </StatusTag>
          </dd>
          <dt>部门</dt>
          <dd>{{ user?.dept?.name || '未归属部门' }}</dd>
          <dt>可登录系统</dt>
          <dd>{{ systems.join('、') || '未授权' }}</dd>
          <dt>角色</dt>
          <dd>{{ roles.join('、') || '无' }}</dd>
        </dl>
      </PanelCard>

      <PanelCard
        title='安全事项'
        description='处理完的事项会自动消失'>
        <ul class='todos'>
          <li
            v-for='item in todos'
            :key='item.key'
            class='todos__item'>
            <StatusTag :tone='item.tone'>
              {{ item.label }}
            </StatusTag>
            <span class='todos__text'>{{ item.text }}</span>
            <el-button
              v-if='item.action'
              link
              type='primary'
              @click='item.action()'>
              {{ item.actionText }}
            </el-button>
          </li>
          <li
            v-if='todos.length === 0'
            class='todos__item todos__item--clear'>
            <StatusTag tone='success'>
              良好
            </StatusTag>
            <span class='todos__text'>没有待处理的安全事项</span>
          </li>
        </ul>
      </PanelCard>
    </div>

    <PanelCard
      title='常用入口'
      description='只列出你有权限访问的页面'>
      <div class='entries'>
        <button
          v-for='entry in entries'
          :key='entry.key'
          class='entries__item'
          type='button'
          @click='go(entry.key)'>
          <span class='entries__label'>{{ entry.label }}</span>
          <span class='entries__group ui-text-muted'>{{ entry.group }}</span>
        </button>
      </div>
    </PanelCard>

    <details
      class='dashboard__raw ui-card'
      open>
      <summary>登录用户：</summary>
      <pre class='ui-text-mono'>{{ userInfo }}</pre>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { SessionService } from '@/services/api';
import { PanelCard, StatusTag } from '@/components/ui';
import type { StatusTone } from '@/components/ui/StatusTag.vue';
import { searchEntries } from '@/configs/page-meta';
import { openPasswordChange } from '@/services/password-change';
import menuFilter from '@/services/menu-filter';
import menuList from '@/configs/menu-configs/index';

interface Todo {
  key: string;
  tone: StatusTone;
  label: string;
  text: string;
  action?: () => void;
  actionText?: string;
}

const router = useRouter();
const user = ref<Record<string, any> | null>(null);
const userInfo = ref('');

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了';
  if (hour < 12) return '早上好';
  if (hour < 18) return '下午好';
  return '晚上好';
});

const today = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

const systems = computed(() => ((user.value?.systems as Array<{ name: string }>) ?? []).map(item => item.name));
const roles = computed(() => ((user.value?.roles as Array<{ name: string }>) ?? []).map(item => item.name));
const needsPasswordChange = computed(() => user.value?.mustChangePassword === true);

const todos = computed<Todo[]>(() => {
  const list: Todo[] = [];
  if (needsPasswordChange.value) {
    list.push({ key: 'password', tone: 'warning', label: '待处理', text: '密码是初始化或被重置的，修改前无法进行其它操作', action: openPasswordChange, actionText: '去修改' });
  }
  const identities = (user.value?.identities as unknown[])?.length ?? 0;
  if (identities === 0 && !user.value?.mobile && !user.value?.username) {
    list.push({ key: 'identity', tone: 'info', label: '建议', text: '账号还没有任何登录凭据，绑定一种第三方账号或设置用户名密码', action: () => go('account'), actionText: '去绑定' });
  }
  return list;
});

const entries = computed(() => searchEntries(menuFilter(menuList)).filter(entry => entry.key !== 'welcome').slice(0, 12));

const go = (name: string) => router.push({ name });

onMounted(async () => {
  const res = await SessionService.getUser();
  user.value = res.data?.data ?? null;
  userInfo.value = JSON.stringify(res.data?.data ?? {}, null, 2);
});
</script>

<style lang="scss" scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.dashboard__hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-6);
  padding: var(--space-6);
  background:
    linear-gradient(120deg, var(--color-primary-soft), transparent 60%),
    var(--color-bg-surface);

  h2 {
    margin-top: var(--space-1);
    font-size: var(--font-size-2xl);
  }
}

.dashboard__lede {
  margin-top: var(--space-1);
}

.dashboard__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: var(--space-4);
}

.facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-2) var(--space-4);
  margin: 0;
  font-size: var(--font-size-sm);

  dt {
    color: var(--color-text-muted);
  }

  dd {
    margin: 0;
  }
}

.todos {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.todos__item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  font-size: var(--font-size-sm);
}

.todos__text {
  flex: 1;
  color: var(--color-text-secondary);
}

.entries {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--space-2);
}

.entries__item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-surface);
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--duration-fast) var(--ease-out), background var(--duration-fast) var(--ease-out);

  &:hover {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
  }
}

.entries__group {
  font-size: var(--font-size-xs);
}

.dashboard__raw {
  padding: 0 var(--space-5);

  summary {
    padding: var(--space-3) 0;
    color: var(--color-text-muted);
    font-size: var(--font-size-sm);
    cursor: pointer;
  }

  pre {
    margin: 0 0 var(--space-4);
    padding: var(--space-4);
    overflow: auto;
    border-radius: var(--radius-md);
    background: var(--color-bg-sunken);
  }
}
</style>

<route>
  {
    "name":"welcome"
  }
</route>
