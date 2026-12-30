import { onBeforeUnmount, onMounted, readonly, ref } from 'vue';

const STORAGE_KEY = 'lws-sidebar-collapsed';
const COMPACT_WIDTH = 1200;
const MOBILE_WIDTH = 992;

const collapsed = ref(read());
const mobileOpen = ref(false);
const viewport = ref(typeof window === 'undefined' ? COMPACT_WIDTH : window.innerWidth);

function read(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const remember = (value: boolean): void => {
  try {
    localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
  } catch {
    // See use-theme: storage is optional.
  }
};

const update = (): void => {
  viewport.value = window.innerWidth;
  if (viewport.value >= COMPACT_WIDTH && collapsed.value && read() !== true) {
    collapsed.value = false;
  }
  if (viewport.value >= MOBILE_WIDTH) {
    mobileOpen.value = false;
  }
};

/** Sidebar state: collapsed on purpose, or squeezed automatically on narrow screens, a drawer on phones. */
export const useLayout = () => {
  const onResize = (): void => update();

  onMounted(() => {
    update();
    window.addEventListener('resize', onResize);
  });
  onBeforeUnmount(() => window.removeEventListener('resize', onResize));

  return {
    collapsed: readonly(collapsed),
    mobileOpen: readonly(mobileOpen),
    isMobile: () => viewport.value < MOBILE_WIDTH,
    autoCollapsed: () => viewport.value < COMPACT_WIDTH,
    toggle: () => {
      collapsed.value = !collapsed.value;
      remember(collapsed.value);
    },
    openMobile: () => {
      mobileOpen.value = true;
    },
    closeMobile: () => {
      mobileOpen.value = false;
    }
  };
};
