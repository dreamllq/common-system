import { defineConfig, devices } from '@playwright/test';
import { e2eEnv, serverEnv, webServerEnv } from './src/config/env';

export default defineConfig({
  testDir: './src',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 15_000
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: e2eEnv.webUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  globalSetup: './src/global-setup.ts',
  webServer: [
    {
      command: 'pnpm --filter web-server exec node dist/main.js',
      url: `${e2eEnv.apiUrl}/api/auth/verify`,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: serverEnv
    },
    {
      command: 'pnpm --filter web-client exec vite preview --host 127.0.0.1 --port 4173 --strictPort',
      url: `${e2eEnv.webUrl}${e2eEnv.webBasePath}/`,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: webServerEnv
    }
  ]
});
