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
        'src/**/*.entity.ts',
        'src/**/*.module.ts'
      ],
      lines: 11,
      statements: 11
    }
  }
});
