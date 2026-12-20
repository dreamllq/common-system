<template>
  <div />
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router';
import { AuthService } from '@/services/api';
import { cookieAuthHeaders, markAuthenticatedFor } from '@/services/auth-session';
import { onMounted } from 'vue';

const { query } = useRoute();
const { code } = query;

onMounted(async () => {
  const res = await AuthService.loginByCode({ headers: cookieAuthHeaders(), body: { code: code as string } });
  markAuthenticatedFor(res.data?.data.expires_in ?? 0);
  window.location.href = '/web';
});
</script>

<style scoped>

</style>