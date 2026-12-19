<template>
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div v-html='html' />
</template>

<script setup lang="ts">
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { computed } from 'vue';

const props = defineProps({
  md: {
    type: String,
    default: ''
  }
});

const html = computed(() => DOMPurify.sanitize(marked.parse(props.md ?? '') as string));

</script>

<style scoped>

</style>
