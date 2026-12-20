import { beforeEach, describe, expect, it } from 'vitest';
import {
  PASSWORD_CHANGE_REQUIRED_CODE,
  dismissPasswordChange,
  isPasswordChangeRequired,
  isPasswordChangeVisible,
  openPasswordChange,
  passwordChangeDone,
  requirePasswordChange
} from './password-change';

describe('password change state', () => {
  beforeEach(() => {
    passwordChangeDone();
  });

  it('is the code the server answers with while a password change is pending', () => {
    expect(PASSWORD_CHANGE_REQUIRED_CODE).toBe(11019);
  });

  it('opens the dialog on request and lets the user close it again', () => {
    expect(isPasswordChangeVisible.value).toBe(false);

    openPasswordChange();

    expect(isPasswordChangeVisible.value).toBe(true);
    expect(isPasswordChangeRequired.value).toBe(false);

    dismissPasswordChange();

    expect(isPasswordChangeVisible.value).toBe(false);
  });

  it('keeps the dialog open while the server waits for the password to be changed', () => {
    requirePasswordChange();

    expect(isPasswordChangeVisible.value).toBe(true);
    expect(isPasswordChangeRequired.value).toBe(true);

    dismissPasswordChange();

    expect(isPasswordChangeVisible.value).toBe(true);
  });

  it('releases the dialog once the password was changed', () => {
    requirePasswordChange();

    passwordChangeDone();

    expect(isPasswordChangeRequired.value).toBe(false);
    expect(isPasswordChangeVisible.value).toBe(false);
  });
});
