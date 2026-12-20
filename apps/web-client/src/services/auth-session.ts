export const CSRF_COOKIE = 'lws_csrf';
export const CSRF_HEADER = 'x-csrf-token';
export const AUTH_MODE_HEADER = 'x-auth-mode';
export const REFRESH_ENDPOINT = '/api/auth/refresh';
export const REFRESH_MARGIN_MS = 60 * 1000;

const EXPIRES_AT_KEY = 'lws_auth_expires_at';
const SAFE_METHODS = ['get', 'head', 'options'];
const AUTH_ENDPOINT_PREFIX = '/api/auth/';

export const cookieAuthHeaders = (): Record<string, string> => ({ [AUTH_MODE_HEADER]: 'cookie' });

export const readCookie = (name: string): string | undefined => {
  const prefix = `${name}=`;
  const part = document.cookie
    .split(';')
    .map(item => item.trim())
    .find(item => item.startsWith(prefix));
  return part ? decodeURIComponent(part.slice(prefix.length)) : undefined;
};

export const authExpiresAt = (): number | null => {
  const raw = localStorage.getItem(EXPIRES_AT_KEY);
  if (raw === null) {
    return null;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
};

export const markAuthenticated = (expiresAt: number) => {
  localStorage.setItem(EXPIRES_AT_KEY, String(Math.round(expiresAt)));
};

export const markAuthenticatedFor = (expiresInSeconds: number) => markAuthenticated(Date.now() + expiresInSeconds * 1000);

export const clearAuth = () => {
  localStorage.removeItem(EXPIRES_AT_KEY);
};

export const hasLiveSession = () => {
  const expiresAt = authExpiresAt();
  return expiresAt !== null && expiresAt - Date.now() > REFRESH_MARGIN_MS;
};

export const isAuthEndpoint = (url: string | undefined) => typeof url === 'string' && url.includes(AUTH_ENDPOINT_PREFIX);

export const isSafeMethod = (method: string | undefined) => SAFE_METHODS.includes(String(method).toLowerCase());

export const csrfToken = () => readCookie(CSRF_COOKIE);

type RefreshFetcher = typeof fetch;
let fetchRefresh: RefreshFetcher = (url, init) => fetch(url, init);
let pending: Promise<boolean> | null = null;

export const refreshSession = (): Promise<boolean> => {
  if (!pending) {
    pending = fetchRefresh(REFRESH_ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...cookieAuthHeaders() }
    })
      .then(async response => {
        if (!response.ok) {
          return false;
        }
        const body = (await response.json()) as { data?: { expires_in?: number } };
        if (typeof body.data?.expires_in !== 'number') {
          return false;
        }
        markAuthenticatedFor(body.data.expires_in);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        pending = null;
      });
  }
  return pending;
};

export const setRefreshFetcher = (fetcher: RefreshFetcher) => {
  fetchRefresh = fetcher;
};

export const ensureAuthenticated = async (): Promise<boolean> => {
  if (hasLiveSession()) {
    return true;
  }
  if (authExpiresAt() === null && !csrfToken()) {
    return false;
  }
  return refreshSession();
};
