<template>
  <div v-if='ready' style='width:100%' class='rich-editor'>
    <ckeditor
      v-model='editorData'
      :editor='editor'
      :config='editorConfig' />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { Ckeditor } from '@ckeditor/ckeditor5-vue';
import type { EditorConfig } from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';
import ClassicEditor from './build-editor';

const props = defineProps({
  modelValue: {
    type: String,
    default: ''
  }
});
const emit = defineEmits(['update:modelValue']);

const ready = ref(false);
const editor = ClassicEditor;
const editorData = ref(props.modelValue);
const editorConfig = ref<EditorConfig>({});

onMounted(() => {
  ready.value = true;
});

watch(() => props.modelValue, (value) => {
  if (value !== editorData.value) {
    editorData.value = value;
  }
});

watch(editorData, (value) => {
  emit('update:modelValue', value);
});
</script>

<style lang="scss">
.rich-editor {
  .ck.ck-editor__main > .ck-content {
    min-height: 300px;
  }
}
.ck {
    --ck-z-modal: calc( var(--ck-z-default) + 5000 );
}
</style>
