import { beforeEach, describe, expect, it } from 'vitest';
import { clearToken, getToken, setToken } from './token';

describe('token', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns null when no token was stored', () => {
    expect(getToken()).toBeNull();
  });

  it('stores and reads the token from local storage', () => {
    setToken('token-1');

    expect(getToken()).toBe('token-1');
    expect(localStorage.getItem('token')).toBe('token-1');
  });

  it('replaces a previously stored token', () => {
    setToken('token-1');
    setToken('token-2');

    expect(getToken()).toBe('token-2');
  });

  it('removes the token on clear', () => {
    setToken('token-1');

    clearToken();

    expect(getToken()).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
  });
});
