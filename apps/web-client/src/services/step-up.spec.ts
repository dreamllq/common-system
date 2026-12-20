import { beforeEach, describe, expect, it } from 'vitest';
import { REAUTH_FAILED_CODE, STEP_UP_REQUIRED_CODE, finishReauth, isReauthVisible, requestReauth } from './step-up';

describe('step-up state', () => {
  beforeEach(() => {
    finishReauth(false);
  });

  it('opens the dialog and resolves every waiting request with the outcome', async () => {
    expect(isReauthVisible.value).toBe(false);

    const first = requestReauth();
    const second = requestReauth();

    expect(isReauthVisible.value).toBe(true);
    finishReauth(true);
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(isReauthVisible.value).toBe(false);
  });

  it('tells the requests that they were abandoned when the user cancels', async () => {
    const pending = requestReauth();

    finishReauth(false);

    await expect(pending).resolves.toBe(false);
  });

  it('names the codes the server answers with', () => {
    expect(STEP_UP_REQUIRED_CODE).toBe(11025);
    expect(REAUTH_FAILED_CODE).toBe(11026);
  });
});
