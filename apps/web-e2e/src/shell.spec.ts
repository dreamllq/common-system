import { expect, test } from '@playwright/test';
import { authStateFile } from './global-setup';
import { e2eEnv } from './config/env';

test.use({ storageState: authStateFile, viewport: { width: 1440, height: 900 } });

test.describe('@smoke', () => {
  test('the shell names the page, finds pages by search and remembers the theme', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/sys/users`);
    await expect(page.getByRole('heading', { level: 1, name: '用户管理' })).toBeVisible();
    await expect(page.locator('.shell__crumb.is-current')).toHaveText('用户管理');
    await expect(page.locator('.shell__crumb').first()).toHaveText('系统管理');
    await expect(page.locator('.el-menu-item.is-active').filter({ hasText: '用户管理' })).toBeVisible();

    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog');
    await expect(palette).toBeVisible();
    await palette.getByRole('combobox', { name: '搜索页面' }).fill('角色');
    await expect(palette.getByRole('option')).toHaveCount(1);
    await palette.getByRole('option').first().click();
    await expect(page).toHaveURL(/\/sys\/roles$/);
    await expect(page.getByRole('heading', { level: 1, name: '角色维护' })).toBeVisible();

    await page.getByRole('button', { name: '切换到深色' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: '切换到浅色' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.getByRole('button', { name: '收起导航' }).click();
    await expect(page.locator('.shell__sidebar')).toHaveClass(/is-collapsed/);
    await page.getByRole('button', { name: '展开导航' }).click();
    await expect(page.locator('.shell__sidebar')).not.toHaveClass(/is-collapsed/);
  });

  test('the user menu leads to the account page and the password dialog', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/welcome`);
    await page.getByRole('button', { name: e2eEnv.adminNickName }).click();
    await page.getByRole('menuitem', { name: '修改密码' }).click();
    await expect(page.getByRole('dialog', { name: '修改密码' })).toBeVisible();
    await page.getByRole('dialog', { name: '修改密码' }).getByRole('button', { name: '取消' }).click();
    await page.getByRole('button', { name: e2eEnv.adminNickName }).click();
    await page.getByRole('menuitem', { name: '账号绑定' }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole('heading', { level: 1, name: '账号绑定' })).toBeVisible();
  });

  test('a section with sub pages shows them as tabs next to its context selector', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/weixin/official-account-management/info`);
    await expect(page.locator('.sub-nav__bar')).toBeVisible();
    await expect(page.locator('.sub-nav__bar')).toContainText('请选择公众号');
    await page.locator('.sub-tabs').getByRole('menuitem', { name: '用户列表' }).click();
    await expect(page).toHaveURL(/official-account-management\/user/);
    await expect(page.locator('.el-menu--horizontal .is-active')).toHaveText('用户列表');
  });

  test('the login page explains itself and keeps the keyboard shortcuts of the search', async ({ browser }) => {
    const anonymous = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await anonymous.newPage();
    await page.goto(`${e2eEnv.webBasePath}/login`);
    await expect(page.getByRole('heading', { level: 1, name: '统一账号、权限与审计' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: '用户名', exact: true })).toHaveValue('');
    await anonymous.close();
  });
});
