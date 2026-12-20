import { readonly, ref } from 'vue';

export const STEP_UP_REQUIRED_CODE = 11025;
export const REAUTH_FAILED_CODE = 11026;

const visible = ref(false);
const waiting: { resolve: (verified: boolean) => void }[] = [];

export const isReauthVisible = readonly(visible);

export const requestReauth = (): Promise<boolean> =>
  new Promise(resolve => {
    waiting.push({ resolve });
    visible.value = true;
  });

export const finishReauth = (verified: boolean): void => {
  visible.value = false;
  waiting.splice(0).forEach(entry => entry.resolve(verified));
};
