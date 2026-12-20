import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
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
const TIMEOUT_STATUS = -1;

type RetryableConfig = InternalAxiosRequestConfig & { [RETRIED]?: boolean };

const isStatus = (error: AxiosError, status: number) => error.response?.status === status;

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
  const body = error.response?.data as { code?: unknown; message?: unknown } | undefined;
  if (!body || typeof body !== 'object') {
    return null;
  }
  const { code, message } = body;
  if (typeof code !== 'number' || typeof message !== 'string' || message.length === 0) {
    return null;
  }
  return code === error.response?.status ? null : new InterfaceError(message, code);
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
      return mapFailure(error);
    }
  );
}
