<template>
  <div class='shell'>
    <aside
      class='shell__sidebar'
      :class='{ "is-collapsed": sidebarCollapsed }'>
      <router-link
        class='shell__brand'
        :to='{ name: "welcome" }'>
        <span class='shell__logo'>控</span>
        <span
          v-if='!sidebarCollapsed'
          class='shell__brand-text'>
          <strong>管理控制台</strong>
          <small>统一账号与权限</small>
        </span>
      </router-link>
      <nav
        class='shell__nav'
        aria-label='主导航'>
        <SideNav
          :items='menu'
          :active='activeKey'
          :collapsed='sidebarCollapsed' />
      </nav>
      <button
        class='shell__collapse'
        type='button'
        :aria-label='sidebarCollapsed ? "展开导航" : "收起导航"'
        @click='toggleSidebar'>
        <el-icon>
          <Expand v-if='sidebarCollapsed' />
          <Fold v-else />
        </el-icon>
      </button>
    </aside>

    <el-drawer
      v-model='mobileModel'
      class='shell__drawer'
      direction='ltr'
      size='240px'
      :with-header='false'>
      <div class='shell__drawer-inner'>
        <SideNav
          :items='menu'
          :active='activeKey'
          :collapsed='false'
          @select='closeMobile' />
      </div>
    </el-drawer>

    <div class='shell__main'>
      <header class='shell__header'>
        <div class='shell__header-left'>
          <button
            class='shell__icon-button shell__mobile-toggle'
            type='button'
            aria-label='打开导航'
            @click='openMobile'>
            <el-icon>
              <Menu />
            </el-icon>
          </button>
          <nav
            class='shell__crumbs'
            aria-label='面包屑'>
            <template
              v-for='(crumb, index) in crumbs'
              :key='crumb.key'>
              <span
                v-if='index > 0'
                class='shell__crumb-separator'>/</span>
              <span
                class='shell__crumb'
                :class='{ "is-current": index === crumbs.length - 1 }'>
                {{ crumb.label }}
              </span>
            </template>
          </nav>
        </div>
        <div class='shell__header-right'>
          <button
            class='shell__search'
            type='button'
            @click='paletteOpen = true'>
            <el-icon>
              <Search />
            </el-icon>
            <span class='shell__search-text'>搜索页面</span>
            <kbd class='shell__kbd'>{{ shortcut }}</kbd>
          </button>
          <button
            class='shell__icon-button'
            type='button'
            :aria-label='theme === "dark" ? "切换到浅色" : "切换到深色"'
            @click='toggleTheme'>
            <el-icon>
              <Sunny v-if='theme === "dark"' />
              <Moon v-else />
            </el-icon>
          </button>
          <el-dropdown
            class='shell__user'
            trigger='click'
            @command='onUserCommand'>
            <button
              class='shell__user-button'
              type='button'>
              <span class='shell__avatar'>{{ initial }}</span>
              <span class='shell__user-name'>{{ user?.nickName || user?.username || '-' }}</span>
              <el-icon class='shell__user-caret'>
                <ArrowDown />
              </el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <div class='shell__user-card'>
                  <strong>{{ user?.nickName || user?.username || '-' }}</strong>
                  <span>{{ accountLine }}</span>
                </div>
                <el-dropdown-item
                  command='account'
                  icon='User'>
                  账号绑定
                </el-dropdown-item>
                <el-dropdown-item
                  command='password'
                  icon='Lock'>
                  修改密码
                </el-dropdown-item>
                <el-dropdown-item
                  command='logout'
                  icon='SwitchButton'
                  divided>
                  退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>
      <main class='shell__content'>
        <div
          v-if='!ready'
          class='shell__loading'
          role='status'
          aria-live='polite'>
          <el-icon class='shell__spinner'>
            <Loading />
          </el-icon>
          正在载入账号与权限…
        </div>
        <router-view v-else />
      </main>
    </div>

    <CommandPalette
      v-model='paletteOpen'
      :entries='entries' />
    <BizChangePasswordDialog />
    <BizReauthDialog />
  </div>
</template>

<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox } from 'element-plus';
import { ArrowDown, Expand, Fold, Loading, Lock, Menu, Moon, Search, Sunny, SwitchButton, User } from '@element-plus/icons-vue';
import menuList from '@/configs/menu-configs/index';
import { breadcrumbsOf, menuKeyOf, pageMeta, searchEntries } from '@/configs/page-meta';
import { getUser, init as initUser } from '@/services/user';
import { init as initPermissions } from '@/services/permission';
import { clearAuth } from '@/services/auth-session';
import { AuthService } from '@/services/api';
import { toLogin } from '@/services/session';
import { openPasswordChange } from '@/services/password-change';
import menuFilter from '@/services/menu-filter';
import CommandPalette from './CommandPalette.vue';
import SideNav from './SideNav.vue';
import { useLayout } from './use-layout';
import { useTheme } from './use-theme';
import BizChangePasswordDialog from '@/views/components/common/change-password-dialog.vue';
import BizReauthDialog from '@/views/components/common/reauth-dialog.vue';

const route = useRoute();
const router = useRouter();
const { theme, toggle: toggleTheme } = useTheme();
const { collapsed, mobileOpen, isMobile, autoCollapsed, toggle: toggleSidebar, openMobile, closeMobile } = useLayout();

const ready = ref(false);
const paletteOpen = ref(false);
const user = ref(getUser());

/** Permissioned entries are filtered only once the session's permissions are in, so the menu never freezes on an empty set. */
const menu = computed(() => (ready.value ? menuFilter(menuList) : []));
const entries = computed(() => searchEntries(menu.value));
const crumbs = computed(() => breadcrumbsOf(route.name, menu.value));
const activeKey = computed(() => menuKeyOf(route.name, menu.value) ?? '');
const sidebarCollapsed = computed(() => collapsed.value || (autoCollapsed() && !isMobile()));

const mobileModel = computed({
  get: () => mobileOpen.value,
  set: (value: boolean) => {
    if (!value) {
      closeMobile();
    }
  }
});

const initial = computed(() => (user.value?.nickName || user.value?.username || '?').slice(0, 1).toUpperCase());

const accountLine = computed(() => {
  const kind = user.value?.kind === 'staff' ? '员工' : '客户';
  const dept = (user.value as { dept?: { name?: string } } | null)?.dept?.name;
  return dept ? `${kind} · ${dept}` : kind;
});

/** Shown in the search box. Both Ctrl+K and Cmd+K open it; the hint stays readable in every font. */
const shortcut = 'Ctrl K';

const onUserCommand = async (command: string) => {
  if (command === 'password') {
    openPasswordChange();
    return;
  }
  if (command === 'account') {
    await router.push({ name: 'account' });
    return;
  }
  if (command === 'logout') {
    await ElMessageBox.confirm('确认退出登录吗？', '退出登录');
    await AuthService.logout().catch(() => undefined);
    clearAuth();
    toLogin();
  }
};

const onKeydown = (event: KeyboardEvent): void => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    paletteOpen.value = !paletteOpen.value;
  }
};

onMounted(async () => {
  window.addEventListener('keydown', onKeydown);
  await Promise.all([initPermissions(), initUser()]);
  user.value = getUser();
  ready.value = true;
});

const pageTitle = computed(() => pageMeta(route.name).title);
void pageTitle.value;

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

</script>

<style lang='scss' scoped>
.shell {
  display: flex;
  height: 100%;
  background: var(--color-bg);
}

.shell__sidebar {
  display: flex;
  flex-direction: column;
  flex: none;
  width: var(--layout-sidebar-width);
  background: var(--color-sidebar-bg);
  color: var(--color-sidebar-text);
  transition: width var(--duration-base) var(--ease-out);

  &.is-collapsed {
    width: var(--layout-sidebar-collapsed-width);
  }
}

.shell__brand {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  height: var(--layout-header-height);
  padding: 0 var(--space-4);
  color: var(--color-neutral-0);
}

.shell__logo {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-md);
  background: var(--color-brand-600);
  color: var(--color-neutral-0);
  font-weight: var(--font-weight-semibold);
}

.shell__brand-text {
  display: flex;
  flex-direction: column;
  line-height: var(--line-height-tight);
  white-space: nowrap;

  strong {
    font-size: var(--font-size-md);
  }

  small {
    margin-top: 2px;
    color: var(--color-sidebar-text-muted);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-regular);
  }
}

.shell__nav {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--space-2) 0;
}

.shell__collapse {
  display: grid;
  place-items: center;
  height: 44px;
  margin: var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-sidebar-text-muted);
  font-size: 18px;
  cursor: pointer;

  &:hover {
    background: var(--color-sidebar-hover);
    color: var(--color-sidebar-text);
  }
}

.shell__main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.shell__header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  height: var(--layout-header-height);
  padding: 0 var(--layout-content-padding);
  background: var(--color-bg-surface);
  border-bottom: 1px solid var(--color-border);
}

.shell__header-left,
.shell__header-right {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.shell__crumbs {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  white-space: nowrap;
}

.shell__crumb.is-current {
  color: var(--color-text);
  font-weight: var(--font-weight-medium);
}

.shell__crumb-separator {
  color: var(--color-text-disabled);
}

.shell__search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: 32px;
  min-width: 200px;
  padding: 0 var(--space-2) 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-sunken);
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--font-size-sm);
  cursor: pointer;

  &:hover {
    border-color: var(--color-border-strong);
    color: var(--color-text);
  }
}

.shell__search-text {
  flex: 1;
  text-align: left;
}

.shell__kbd {
  padding: 0 6px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.shell__icon-button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 16px;
  cursor: pointer;

  &:hover {
    background: var(--color-bg-hover);
    color: var(--color-text);
  }
}

.shell__mobile-toggle {
  display: none;
}

.shell__user-button {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  max-width: 220px;
  height: 36px;
  padding: 0 var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-weight: var(--font-weight-medium);
  cursor: pointer;

  &:hover {
    background: var(--color-bg-hover);
  }
}

.shell__avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-full);
  background: var(--color-brand-600);
  color: var(--color-neutral-0);
  font-size: var(--font-size-sm);
}

.shell__user-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shell__user-caret {
  color: var(--color-text-muted);
  font-size: 12px;
}

.shell__user-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--space-2) var(--space-3) var(--space-1);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);

  strong {
    color: var(--color-text);
    font-size: var(--font-size-sm);
  }
}

.shell__content {
  flex: 1;
  min-height: 0;
  padding: var(--layout-content-padding);
  overflow-y: auto;
}

.shell__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 240px;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.shell__spinner {
  font-size: 18px;
  animation: shell-spin 1s linear infinite;
}

@keyframes shell-spin {
  to {
    transform: rotate(360deg);
  }
}

.shell__drawer :deep(.el-drawer__body) {
  padding: 0;
  background: var(--color-sidebar-bg);
}

.shell__drawer-inner {
  height: 100%;
  padding-top: var(--space-2);
}

@media (max-width: 1200px) {
  .shell__search {
    min-width: 0;

    .shell__search-text,
    .shell__kbd {
      display: none;
    }
  }
}

@media (max-width: 992px) {
  .shell__sidebar {
    display: none;
  }

  .shell__mobile-toggle {
    display: grid;
  }

  .shell__content {
    padding: var(--space-4);
  }

  .shell__user-name {
    display: none;
  }
}
</style>
