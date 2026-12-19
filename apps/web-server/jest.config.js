/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  roots: ['<rootDir>/src'],
  testEnvironment: 'node',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }]
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^src/(.*)$': '<rootDir>/src/$1'
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.spec.ts',
    '!src/main.ts',
    '!src/data-source.ts',
    '!src/migration/**',
    '!src/**/*.entity.ts',
    '!src/**/*.module.ts'
  ],
  coverageDirectory: '<rootDir>/coverage',
  coverageThreshold: {
    global: { statements: 1.7, lines: 1.4 },
    './src/auth/auth.service.ts': { lines: 90 },
    './src/auth/local.strategy.ts': { lines: 90 },
    './src/auth/jwt.strategy.ts': { lines: 90 },
    './src/users/users.service.ts': { lines: 90 },
    './src/session/session.service.ts': { lines: 90 },
    './src/sms/sms.service.ts': { lines: 90 },
    './src/roles/roles.service.ts': { lines: 90 },
    './src/setting/setting.service.ts': { lines: 90 },
    './src/weixin-platform/weixin-platform-user/weixin-platform-user.service.ts': { lines: 90 },
    './src/weixin-platform/weixin-mini-program/weixin-mini-program.service.ts': { lines: 75 },
    './src/weixin-platform/weixin-mini-program/util.ts': { lines: 90 },
    './src/filters/http-exception.filter.ts': { lines: 90 },
    './src/interceptors/transform.interceptor.ts': { lines: 90 },
    './src/pipes/validate.pipe.ts': { lines: 90 },
    './src/ws/ws-message/ws-message.service.ts': { lines: 90 },
    './src/ws/ws-message/ws-message.gateway.ts': { lines: 90 },
    './src/fs/fs.service.ts': { lines: 50 }
  },
  clearMocks: true
};
