import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

export const ACCESS_TOKEN_COOKIE = 'lws_access_token';
export const REFRESH_TOKEN_COOKIE = 'lws_refresh_token';
export const CSRF_COOKIE = 'lws_csrf';
export const AUTH_MODE_HEADER = 'x-auth-mode';
export const CSRF_HEADER = 'x-csrf-token';

export function readCookie(header: string | string[] | undefined, name: string): string | undefined {
  if (!header || Array.isArray(header)) {
    return undefined;
  }
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) {
      continue;
    }
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return undefined;
}

export const requestCookie = (request: Request, name: string) => readCookie(request.headers.cookie, name);

export const safeEqual = (left: string | undefined, right: string | undefined): boolean => {
  if (!left || !right) {
    return false;
  }
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
};
