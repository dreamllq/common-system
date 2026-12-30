<template>
  <el-dialog
    v-model='visible'
    class='palette'
    width='560px'
    align-center
    :show-close='false'
    @opened='focusInput'>
    <div class='palette__search'>
      <el-icon>
        <Search />
      </el-icon>
      <input
        ref='inputRef'
        v-model='keyword'
        class='palette__input'
        placeholder='搜索页面，回车打开'
        role='combobox'
        aria-label='搜索页面'
        @keydown.down.prevent='move(1)'
        @keydown.up.prevent='move(-1)'
        @keydown.enter.prevent='openSelected'
        @keydown.esc='visible = false'>
      <kbd class='palette__kbd'>Esc</kbd>
    </div>
    <ul
      class='palette__list'
      role='listbox'>
      <li
        v-for='(entry, index) in results'
        :key='entry.key'
        class='palette__item'
        :class='{ "is-active": index === cursor }'
        role='option'
        :aria-selected='index === cursor'
        @mouseenter='cursor = index'
        @click='choose(entry)'>
        <span class='palette__label'>{{ entry.label }}</span>
        <span class='palette__group'>{{ entry.group }}</span>
      </li>
      <li
        v-if='results.length === 0'
        class='palette__empty'>
        没有匹配的页面
      </li>
    </ul>
  </el-dialog>
</template>

<script setup lang='ts'>
import { computed, nextTick, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Search } from '@element-plus/icons-vue';
import type { SearchEntry } from '@/configs/page-meta';

const props = defineProps<{ modelValue: boolean; entries: SearchEntry[] }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();
const router = useRouter();

const keyword = ref('');
const cursor = ref(0);
const inputRef = ref<HTMLInputElement>();

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
});

const results = computed(() => {
  const wanted = keyword.value.trim().toLowerCase();
  const list = wanted.length === 0 ? props.entries : props.entries.filter(entry => `${entry.label} ${entry.group}`.toLowerCase().includes(wanted));
  return list.slice(0, 12);
});

watch(results, () => {
  cursor.value = 0;
});

const move = (step: number): void => {
  if (results.value.length === 0) {
    return;
  }
  cursor.value = (cursor.value + step + results.value.length) % results.value.length;
};

const choose = async (entry: SearchEntry): Promise<void> => {
  visible.value = false;
  await router.push({ name: entry.key });
};

const openSelected = (): void => {
  const entry = results.value[cursor.value];
  if (entry) {
    void choose(entry);
  }
};

const focusInput = async (): Promise<void> => {
  keyword.value = '';
  await nextTick();
  inputRef.value?.focus();
};
</script>

<style lang='scss' scoped>
.palette {
  border-radius: var(--radius-xl);
}

.palette :deep(.el-dialog__header) {
  display: none;
}

.palette :deep(.el-dialog__body) {
  padding: var(--space-3);
}

.palette__search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-muted);
}

.palette__input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-size-md);

  &::placeholder {
    color: var(--color-text-disabled);
  }
}

.palette__kbd {
  padding: 1px 6px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.palette__list {
  margin: 0;
  padding: var(--space-1) 0 0;
  list-style: none;
  max-height: 360px;
  overflow-y: auto;
}

.palette__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 8px var(--space-3);
  border-radius: var(--radius-md);
  cursor: pointer;
  color: var(--color-text);

  &.is-active {
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }
}

.palette__group {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.palette__empty {
  padding: var(--space-4);
  color: var(--color-text-muted);
  text-align: center;
}
</style>
