import axios from 'axios';

export interface IdentityHttpRequest {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  query?: Record<string, string | undefined>;
  form?: Record<string, string>;
  json?: Record<string, unknown>;
  timeoutMs?: number;
}

export interface IdentityHttpResponse {
  status: number;
  contentType: string;
  data: string;
}

export type IdentityHttp = (
  request: IdentityHttpRequest,
) => Promise<IdentityHttpResponse>;

export const PROVIDER_ERROR_CODES = {
  exchangeFailed: 11030,
  notRegistered: 11031,
  alreadyBound: 11032,
  lastLoginMethod: 11033,
  stateInvalid: 11034,
} as const;

export class IdentityExchangeError extends Error {
  constructor(
    readonly provider: string,
    readonly code: 'exchangeFailed' | 'stateInvalid',
    message: string,
    readonly upstreamStatus?: number,
  ) {
    super(message);
  }
}

export const buildUrl = (url: string, query: Record<string, string | undefined> = {}): string => {
  const separator = url.includes('?') ? '&' : '?';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      search.set(key, value);
    }
  }
  return `${url}${separator}${search.toString()}`;
};

/** Providers answer with plain json, url encoded pairs or a jsonp callback; read all three. */
export const parseBody = (data: string): Record<string, unknown> => {
  const text = data.trim();
  if (text.length === 0) {
    return {};
  }
  const jsonp = /^[a-zA-Z_$][\w$]*\(([\s\S]*)\)\s*;?$/.exec(text);
  const candidate = (jsonp ? jsonp[1] : text).trim();
  if (candidate.startsWith('{')) {
    return JSON.parse(candidate) as Record<string, unknown>;
  }
  return Object.fromEntries(new URLSearchParams(candidate));
};

const axiosHttp: IdentityHttp = async (request) => {
  const response = await axios.request({
    method: request.method,
    url: buildUrl(request.url, request.query),
    headers: request.headers,
    data:
      request.json ??
      (request.form ? new URLSearchParams(request.form).toString() : undefined),
    timeout: request.timeoutMs ?? 10_000,
    responseType: 'text',
    transformResponse: [(value) => value],
    maxRedirects: 0,
    validateStatus: () => true,
  });
  const contentType = response.headers?.['content-type'];
  return {
    status: response.status,
    contentType: Array.isArray(contentType)
      ? contentType[0]
      : String(contentType ?? ''),
    data:
      typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data ?? ''),
  };
};

export const defaultIdentityHttp: IdentityHttp = axiosHttp;

const readBody = (data: string): Record<string, unknown> => {
  try {
    return parseBody(data);
  } catch {
    return {};
  }
};

export const assertOk = (
  provider: string,
  step: string,
  response: IdentityHttpResponse,
  reject: (body: Record<string, unknown>) => string | null,
): Record<string, unknown> => {
  const body = readBody(response.data);
  const problem = reject(body);
  if (response.status >= 400) {
    throw new IdentityExchangeError(
      provider,
      'exchangeFailed',
      `第三方接口返回 ${response.status}（${step}）${problem ? `：${problem}` : ''}`,
      response.status,
    );
  }
  if (problem) {
    throw new IdentityExchangeError(
      provider,
      'exchangeFailed',
      `第三方接口拒绝（${step}）：${problem}`,
      response.status,
    );
  }
  return body;
};
