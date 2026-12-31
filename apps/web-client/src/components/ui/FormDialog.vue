<template>
  <el-dialog
    v-model='visible'
    :title='title'
    :width='width'
    :close-on-click-modal='false'
    destroy-on-close
    append-to-body
    class='scroll-body'
    top='6vh'
    @keydown='onKeydown'>
    <p
      v-if='description'
      class='form-dialog__description'>
      {{ description }}
    </p>
    <slot />
    <template #footer>
      <slot name='footer'>
        <el-button @click='close(false)'>
          取消
        </el-button>
        <el-button
          type='primary'
          :loading='loading'
          @click='onConfirm'>
          {{ confirmText }}
        </el-button>
      </slot>
    </template>
  </el-dialog>
</template>

<script setup lang='ts'>
import { computed, ref, watch } from 'vue';

type Size = 'sm' | 'md' | 'lg';
/** Resolve to close the dialog; return `false` to keep it open; reject to keep it open without a message. */
type ConfirmHandler = () => Promise<void | false> | void | false;

const props = withDefaults(
  defineProps<{ title: string; size?: Size; confirmText?: string; description?: string; onConfirm?: ConfirmHandler }>(),
  { size: 'sm', confirmText: '保存', description: '', onConfirm: undefined }
);

const WIDTHS: Record<Size, string> = { sm: 'var(--layout-dialog-sm)', md: 'var(--layout-dialog-md)', lg: 'var(--layout-dialog-lg)' };

const visible = ref(false);
const loading = ref(false);
const width = computed(() => WIDTHS[props.size]);
let saved = false;
let resolver: ((value: boolean) => void) | null = null;

/** Resolves `true` when the page saved, `false` when the user cancelled; never rejects. */
const open = (): Promise<boolean> => {
  saved = false;
  visible.value = true;
  return new Promise(resolve => {
    resolver = resolve;
  });
};

const close = (isSaved: boolean) => {
  saved = isSaved;
  visible.value = false;
};

const onConfirm = async () => {
  loading.value = true;
  try {
    const outcome = await props.onConfirm?.();
    if (outcome !== false) {
      close(true);
    }
  } catch {
    return;
  } finally {
    loading.value = false;
  }
};

watch(visible, value => {
  if (!value) {
    resolver?.(saved);
    resolver = null;
  }
});

const onKeydown = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null;
  if (event.key === 'Enter' && !event.isComposing && target?.tagName !== 'TEXTAREA' && !loading.value) {
    event.preventDefault();
    onConfirm();
  }
};

defineExpose({ open, close });
</script>

<style lang='scss' scoped>
.form-dialog__description {
  margin-bottom: var(--space-4);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-loose);
}
</style>
