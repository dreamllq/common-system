import { resolve } from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [{ find: /^src\//, replacement: `${resolve(__dirname, 'src')}/` }]
  },
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    clearMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        'src/main.ts',
        'src/data-source.ts',
        'src/migration/**',
        'src/seed/**',
        'src/**/*.entity.ts',
        'src/**/*.module.ts'
      ],
      thresholds: {
        lines: 11,
        statements: 11,
        'src/auth/auth.service.ts': { lines: 90 },
        'src/auth/*.strategy.ts': { lines: 90 },
        'src/users/users.service.ts': { lines: 90 },
        'src/session/session.service.ts': { lines: 90 },
        'src/sms/sms.service.ts': { lines: 90 },
        'src/roles/roles.service.ts': { lines: 90 },
        'src/resources/resources.service.ts': { lines: 90 },
        'src/department/department.service.ts': { lines: 90 },
        'src/setting/setting.service.ts': { lines: 90 },
        'src/custom-cache/*.service.ts': { lines: 90 },
        'src/weixin-platform/weixin-platform-user/*.service.ts': { lines: 90 },
        'src/weixin/weixin-official-account-config/*.service.ts': { lines: 90 },
        'src/weixin-platform/weixin-mini-program/*.service.ts': { lines: 90 },
        'src/iam/**/*.ts': { lines: 90 },
        'src/auth/guards/*.guard.ts': { lines: 90 },
        'src/audit/audit-query.service.ts': { lines: 90 },
        'src/audit/audit-retention.service.ts': { lines: 90 },
        'src/initialization/*.service.ts': { lines: 90 },
        'src/weixin-platform/wechat-open-api/*.ts': { lines: 90 },
        'src/weixin-platform/wechat-pay/*.ts': { lines: 90 },
        'src/weixin-platform/wechat-pay-center/*.service.ts': { lines: 90 },
        'src/weixin-platform/wechat-pay-center-notify/weixin-pay-notify.middleware.ts': { lines: 90 },
        'src/weixin/weixin-pay/weixin-pay.service.ts': { lines: 90 },
        'src/weixin-platform/weixin-official-account/*.service.ts': { lines: 90 },
        'src/weixin-platform/weixin-official-account-oauth/*.service.ts': { lines: 90 },
        'src/weixin-platform/weixin-official-account-notify/wechat-message.ts': { lines: 95 },
        'src/weixin-platform/weixin-official-account-notify/*.middleware.ts': { lines: 90 },
        'src/weixin-platform/weixin-official-account-notify/*.service.ts': { lines: 90 },
        'src/filters/*.filter.ts': { lines: 90 },
        'src/interceptors/*.interceptor.ts': { lines: 90 },
        'src/ws/ws-message/*.ts': { lines: 75 },
        'src/fs/fs.service.ts': { lines: 75 },
        'src/weixin/weixin.service.ts': { lines: 80 }
      }
    }
  }
});
