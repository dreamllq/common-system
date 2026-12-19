import { expect, test } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

test.use({ storageState: authStateFile });

test.describe('@smoke rich editor', () => {
  test('renders ckeditor, accepts typing and uploads an image through the api', async ({ page }) => {
    const runtimeErrors: string[] = [];
    page.on('pageerror', (error) => runtimeErrors.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') runtimeErrors.push(`console: ${message.text().slice(0, 500)}`);
    });

    await page.goto(`${e2eEnv.webBasePath}/mall/good`);
    await page.getByRole('button', { name: '创建' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const editable = dialog.locator('.ck-editor__editable');
    await expect(editable).toBeVisible();
    await expect(dialog.locator('.ck-toolbar')).toBeVisible();
    for (const button of ['Bold', 'Italic', 'Link', 'Upload image from computer', 'Insert table']) {
      await expect(dialog.getByRole('button', { name: button, exact: true })).toBeVisible();
    }

    await editable.click();
    await page.keyboard.type('ckeditor 49 smoke');
    await expect(editable.locator('p')).toContainText('ckeditor 49 smoke');

    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64'
    );
    const fileChooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Upload image from computer' }).click();
    await (await fileChooser).setFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: png });

    const image = editable.locator('img[src^="/api/file/static/"]');
    await expect(image).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => image.getAttribute('src')).toMatch(/^\/api\/file\/static\/[0-9a-f-]{36}$/);

    expect(runtimeErrors).toEqual([]);
  });
});
