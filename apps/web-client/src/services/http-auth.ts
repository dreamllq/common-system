import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { requestReauth, STEP_UP_REQUIRED_CODE } from './step-up';
import { AuthorizationError, HttpError, InterfaceError } from './error-definition';
import {
  CSRF_HEADER,
  authExpiresAt,
  clearAuth,
  csrfToken,
  isAuthEndpoint,
  isSafeMethod,
  refreshSession,
  REFRESH_MARGIN_MS
} from './auth-session';

const RETRIED = '__lwsAuthRetried';
const REAUTHED = '__lwsReauthed';
const TIMEOUT_STATUS = -1;

type RetryableConfig = InternalAxiosRequestConfig & { [RETRIED]?: boolean; [REAUTHED]?: boolean };

const isStatus = (error: AxiosError, status: number) => error.response?.status === status;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const keepSessionFresh = async (config: InternalAxiosRequestConfig) => {
  const expiresAt = authExpiresAt();
  if (expiresAt !== null && expiresAt - Date.now() < REFRESH_MARGIN_MS && !isAuthEndpoint(config.url)) {
    await refreshSession();
  }
};

const addCsrfHeader = (config: InternalAxiosRequestConfig) => {
  if (isSafeMethod(config.method)) {
    return;
  }
  const token = csrfToken();
  if (token) {
    config.headers.set(CSRF_HEADER, token);
  }
};

export const businessErrorOf = (error: AxiosError): InterfaceError | null => {
  const body = error.response?.data as { code?: unknown; message?: unknown; details?: unknown } | undefined;
  if (!body || typeof body !== 'object') {
    return null;
  }
  const { code, message, details } = body;
  if (typeof code !== 'number' || typeof message !== 'string' || message.length === 0) {
    return null;
  }
  if (code === error.response?.status) {
    return null;
  }
  return new InterfaceError(message, code, isRecord(details) ? details : undefined);
};

const mapFailure = (error: AxiosError): never => {
  if (error.response) {
    const business = businessErrorOf(error);
    if (error.response.status === 401) {
      throw new AuthorizationError(business?.message ?? '登录过期');
    }
    throw business ?? new HttpError('响应超时，请重试', error.response.status);
  }
  if (error.code === 'ECONNABORTED' && error.message.startsWith('timeout')) {
    throw new HttpError('接口调用超时', TIMEOUT_STATUS);
  }
  throw error;
};

export function installHttpAuth(instance: AxiosInstance) {
  instance.defaults.withCredentials = true;

  instance.interceptors.request.use(async config => {
    await keepSessionFresh(config);
    addCsrfHeader(config);
    return config;
  });

  instance.interceptors.response.use(
    response => {
      if (response.config?.responseType === 'blob') {
        return response;
      }
      const { code, msg } = response.data;
      if (code === 200) {
        return response;
      }
      throw new InterfaceError(msg, code);
    },
    async (error: AxiosError) => {
      const config = error.config as RetryableConfig | undefined;
      if (isStatus(error, 401) && config && !config[RETRIED] && !isAuthEndpoint(config.url)) {
        if (await refreshSession()) {
          config[RETRIED] = true;
          return instance.request(config);
        }
        clearAuth();
      }
      if (businessErrorOf(error)?.code === STEP_UP_REQUIRED_CODE && config && !config[REAUTHED] && !isAuthEndpoint(config.url)) {
        if (await requestReauth()) {
          config[REAUTHED] = true;
          addCsrfHeader(config);
          return instance.request(config);
        }
      }
      return mapFailure(error);
    }
  );
}
