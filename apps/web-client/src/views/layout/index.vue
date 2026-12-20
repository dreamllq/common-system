<template>
  <pro-layout
    v-if='ready'
    ref='layoutRef'
    title='web-client'
    :menu='menu'
    :avatar='avatar'
    @avatar-command='handleCommand'
    @menu-select='onMenuSelect'>
    <router-view />

    <template #avatarDropdown>
      <el-dropdown-menu>
        <el-dropdown-item command='password'>
          修改密码
        </el-dropdown-item>
        <el-dropdown-item
          command='logout'
          divided>
          退出登录
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </pro-layout>
  <biz-change-password-dialog />
  <biz-reauth-dialog />
</template>

<script setup lang="ts">
import { ref, onMounted, reactive, watchEffect } from 'vue';
import { ProLayout } from 'lc-vue-pro-layout';
import { init as permissionInit } from '@/services/permission';
import { init as userInit, getUser } from '@/services/user';
import menuList from '@/configs/menu-configs/index';
import menuFilter from '@/services/menu-filter';
import { useRouter, useRoute } from 'vue-router';
import { ElMessageBox } from 'element-plus';
import { clearAuth } from '@/services/auth-session';
import { AuthService } from '@/services/api';
import { toLogin } from '@/services/session';
import { cloneDeep } from 'lodash';
import BizChangePasswordDialog from '@/views/components/common/change-password-dialog.vue';
import BizReauthDialog from '@/views/components/common/reauth-dialog.vue';
import { openPasswordChange } from '@/services/password-change';

const router = useRouter();
const route = useRoute();

const ready = ref(false);
const menu: any = reactive({
  data: [],
  index: '',
  uniqueOpened: true
});

const avatar = reactive({
  src: '',
  title: '' 
});

const layoutRef = ref();

watchEffect(() => {
  const findMatchedMenu = (menuData) => {
    let matchedMenu;
    menuData.forEach(item => {
      if (route.name === item.key || (Array.isArray(item.subPages) && item.subPages.includes(route.name as string))) {
        matchedMenu = cloneDeep(item);
      } else {
        if (Array.isArray(item.children)) {
          const m = findMatchedMenu(item.children);
          if (m) {
            matchedMenu = m;
          }
        }
      }
    });
    return matchedMenu;
  };

  const matchedMenu = findMatchedMenu(menu.data);
  if (matchedMenu) {
    layoutRef.value?.setMenuIndex(matchedMenu.key);
  }
});

onMounted(async () => {
  await Promise.allSettled([permissionInit(), userInit()]);
  menu.data = menuFilter(menuList);
  const user = getUser();
  avatar.title = user?.nickName || '';
  ready.value = true;
});

const onMenuSelect = (index: string) => {
  console.log(index);
  router.push({ name: index });
};

const handleCommand = async (command: string) => {
  if (command === 'password') {
    openPasswordChange();
    return;
  }
  if (command === 'logout') {
    await ElMessageBox.confirm('确认退出登录吗？', '退出确认');
    await AuthService.logout().catch(() => undefined);
    clearAuth();
    toLogin();
  }
};
</script>

<style scoped>

</style>
