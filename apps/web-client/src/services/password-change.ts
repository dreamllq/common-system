import { readonly, ref } from 'vue';

export const PASSWORD_CHANGE_REQUIRED_CODE = 11019;

const forced = ref(false);
const visible = ref(false);

export const isPasswordChangeRequired = readonly(forced);
export const isPasswordChangeVisible = readonly(visible);

export const requirePasswordChange = () => {
  forced.value = true;
  visible.value = true;
};

export const openPasswordChange = () => {
  visible.value = true;
};

export const dismissPasswordChange = () => {
  if (!forced.value) {
    visible.value = false;
  }
};

export const passwordChangeDone = () => {
  forced.value = false;
  visible.value = false;
};
