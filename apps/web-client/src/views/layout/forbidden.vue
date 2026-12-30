<template>
  <HttpStatus
    code='403'
    title='无权访问'
    text='当前账号的角色没有访问这个页面的权限，或者该页面所属的系统不是当前登录的系统。需要权限时请联系管理员调整角色。' />
</template>

<script setup lang="ts">
import HttpStatus from './status-page.vue';
</script>
