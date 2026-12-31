import { expect, test } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

const menuPages = [
  '/welcome',
  '/account',
  '/sys/users',
  '/sys/roles',
  '/sys/department',
  '/sys/system',
  '/sys/identity-provider',
  '/sys/resources',
  '/sys/setting',
  '/sys/audit',
  '/sys/authz-explain',
  '/fs',
  '/bi',
  '/bi/data',
  '/bi/chart',
  '/bi/view',
  '/weixin/management-center',
  '/weixin/pay',
  '/weixin/official-account-management/info',
  '/weixin/mini-program-management/info',
  '/mall/home',
  '/mall/good-group',
  '/mall/shop',
  '/mall/good',
  '/forum/section',
  '/forum/post',
  '/chat/client',
  '/ai-management/service-type',
  '/ai-management/baidu',
  '/ai-management/aliyun',
  '/online-editor/md',
  '/online-editor/rich-txt'
];

test.use({ storageState: authStateFile });

test.describe('@walkthrough', () => {
  for (const route of menuPages) {
    test(`opens ${route} without runtime or api errors`, async ({ page }) => {
      const errors: string[] = [];
      const apiFailures: string[] = [];

      page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
      page.on('console', (message) => {
        const text = message.text();
        if (message.type() === 'error' && !/Failed to load resource|favicon|vite\.svg/.test(text)) {
          errors.push(`console: ${text.slice(0, 300)}`);
        }
      });
      page.on('response', (response) => {
        const url = response.url();
        if (url.includes('/api/') && response.status() >= 400) {
          apiFailures.push(`${response.status()} ${response.request().method()} ${url.replace(e2eEnv.webUrl, '')}`);
        }
      });

      await page.goto(`${e2eEnv.webBasePath}${route}`);
      await expect(page.getByRole('menuitem', { name: '工作台' }).first()).toBeVisible();
      await page.waitForLoadState('networkidle');

      expect.soft(apiFailures, 'api responses with status >= 400').toEqual([]);
      expect.soft(errors, 'runtime errors').toEqual([]);
      expect(page.url(), 'stays on the requested page').toContain(`${e2eEnv.webBasePath}${route}`);
    });
  }
});
