export const e2eEnv = {
  apiUrl: 'http://127.0.0.1:3100',
  webUrl: 'http://127.0.0.1:4173',
  webBasePath: '/web',
  adminUsername: 'e2e-admin',
  adminPassword: process.env.E2E_ADMIN_PASSWORD || 'E2eAdmin@12345',
  adminNickName: 'E2E Admin'
};

export const wechatAccount = {
  name: 'E2E 公众号',
  appid: 'wx-e2e-official-account',
  appSecret: 'e2e-only-app-secret',
  notifyToken: 'e2e-only-notify-token',
  encodingAesKey: Buffer.alloc(32, 1).toString('base64').slice(0, 43)
};

export const wechatPayMerchant = {
  name: 'E2E 商户',
  mchid: 'e2e-merchant-0001',
  apiV3Key: 'e2e-only-apiv3-key-0123456789abc',
  serialNo: 'E2E-MERCHANT-SERIAL',
  platformSerial: 'PUB_KEY_ID_E2E',
  notifyUrl: 'https://e2e.invalid/weixin-pay/notify'
};

export const serverEnv: Record<string, string> = {
  NODE_ENV: 'test',
  LWS_MYSQL_HOST: '127.0.0.1',
  LWS_MYSQL_PORT: '3307',
  LWS_MYSQL_USERNAME: 'root',
  LWS_MYSQL_PASSWORD: 'root',
  LWS_MYSQL_DATABASE: 'web_test',
  LWS_REDIS_HOST: '127.0.0.1',
  LWS_REDIS_PORT: '6380',
  LWS_REDIS_DB: '0',
  LWS_DB_SYNCHRONIZE: '0',
  LWS_JWT_SECRET: 'e2e-only-secret-0123456789abcdef0123456789abcdef',
  LWS_PORT: '3100',
  LWS_AUTH_ACCESS_TOKEN_TTL_SECONDS: '3600',
  LWS_AUTH_LOGIN_FAILURE_WINDOW_SECONDS: '60',
  LWS_AUTH_LOGIN_LOCK_SECONDS: '2',
  LWS_WEB_URL: e2eEnv.webUrl,
  LWS_SERVER_URL: e2eEnv.apiUrl
};

export const loginProtection = {
  maxFailures: 5,
  lockSeconds: 2
};

export const webServerEnv: Record<string, string> = {
  VITE_PROXY_API_TARGET: e2eEnv.apiUrl
};
