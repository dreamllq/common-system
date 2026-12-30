import { readonly, ref } from 'vue';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'lws-theme';
const theme = ref<Theme>(read());

function read(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

const apply = (value: Theme): void => {
  document.documentElement.dataset.theme = value;
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // A browser that refuses storage still gets the theme for this session.
  }
};

apply(theme.value);

export const useTheme = () => ({
  theme: readonly(theme),
  toggle: () => {
    theme.value = theme.value === 'dark' ? 'light' : 'dark';
    apply(theme.value);
  }
});
