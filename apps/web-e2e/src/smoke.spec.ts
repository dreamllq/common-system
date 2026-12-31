import { expect, test, type Page } from '@playwright/test';
import { e2eEnv } from './config/env';

const usernameInput = (page: Page) => page.getByRole('textbox', { name: '用户名', exact: true });
const passwordInput = (page: Page) => page.getByLabel('密码', { exact: true });
const confirmButton = (page: Page) => page.getByRole('button', { name: '确认' });
const loginUrl = new RegExp(`${e2eEnv.webBasePath}/login`);

const submitCredentials = async (page: Page, password: string) => {
  await usernameInput(page).fill(e2eEnv.adminUsername);
  await passwordInput(page).fill(password);
  await confirmButton(page).click();
};

test.describe('@smoke', () => {
  test('login, open the user list and log out', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/login`);

    await submitCredentials(page, e2eEnv.adminPassword);

    await expect(page).toHaveURL(new RegExp(`${e2eEnv.webBasePath}/welcome$`));
    await expect(page.getByText('登录用户：')).toBeVisible();
    await expect(page.getByText(new RegExp(`"username": "${e2eEnv.adminUsername}"`))).toBeVisible();
    await expect(page.getByRole('menuitem', { name: '用户中心' })).toBeVisible();
    await expect(page.locator('.side-nav .el-menu-item').filter({ hasText: '用户管理' })).toHaveCount(1);
    await expect(page.locator('.side-nav .el-menu-item').filter({ hasText: '安全审计' })).toHaveCount(1);

    await page.goto(`${e2eEnv.webBasePath}/sys/users`);
    await expect(page.getByRole('columnheader', { name: '用户' })).toBeVisible();
    await expect(page.getByRole('cell', { name: e2eEnv.adminUsername })).toBeVisible();

    await page.getByRole('button', { name: e2eEnv.adminNickName }).click();
    await page.getByRole('menuitem', { name: '退出登录' }).click();
    await page.getByRole('button', { name: /确定|确认|OK/ }).click();

    await expect(page).toHaveURL(loginUrl);
    expect((await page.request.get('/api/session/user')).status()).toBe(401);
    expect(await page.evaluate(() => Object.keys(localStorage).some(key => /token/i.test(key)))).toBe(false);
  });

  test('rejects a wrong password without leaving the login page', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/login`);

    await submitCredentials(page, 'not-the-password');
    await expect(confirmButton(page)).toBeEnabled();

    await expect(page).toHaveURL(loginUrl);
    expect((await page.request.get('/api/session/user')).status()).toBe(401);
  });

  test('tells the user why the login failed', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/login`);

    await submitCredentials(page, 'not-the-password');

    await expect(page.getByText('用户名或密码错误')).toBeVisible();
  });

  test('sends anonymous visitors of a protected page to the login page', async ({ page }) => {
    await page.goto(`${e2eEnv.webBasePath}/sys/users`);

    await expect(page).toHaveURL(loginUrl);
  });
});
