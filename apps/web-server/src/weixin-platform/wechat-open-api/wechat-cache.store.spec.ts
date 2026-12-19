import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Mock } from 'vitest';
import { WECHAT_TOKEN_TTL_IN_SECONDS, WechatCacheStore, WechatOAuthCacheStore } from './wechat-cache.store';

describe('WechatCacheStore', () => {
  let cache: { set: Mock; get: Mock; del: Mock };

  beforeEach(() => {
    cache = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
  });

  it('stores values as json with a ttl', async () => {
    const store = new WechatCacheStore(cache as any, 'key', 60);

    await store.set({ accessToken: 'at' });

    expect(cache.set).toHaveBeenCalledWith('key', JSON.stringify({ accessToken: 'at' }), 60);
  });

  it('parses cached json', async () => {
    cache.get.mockResolvedValue(JSON.stringify({ accessToken: 'at' }));
    const store = new WechatCacheStore(cache as any, 'key', 60);

    await expect(store.get()).resolves.toEqual({ accessToken: 'at' });
    expect(cache.get).toHaveBeenCalledWith('key');
  });

  it('returns undefined for a missing or unparsable value', async () => {
    const store = new WechatCacheStore(cache as any, 'key', 60);
    cache.get.mockResolvedValueOnce(undefined);
    cache.get.mockResolvedValueOnce('not json');

    await expect(store.get()).resolves.toBeUndefined();
    await expect(store.get()).resolves.toBeUndefined();
  });

  it('deletes the entry when the value is cleared', async () => {
    const store = new WechatCacheStore(cache as any, 'key', 60);

    await store.set(null);
    await store.set(undefined as any);

    expect(cache.del).toHaveBeenCalledTimes(2);
    expect(cache.del).toHaveBeenCalledWith('key');
    expect(cache.set).not.toHaveBeenCalled();
  });
});

describe('WechatOAuthCacheStore', () => {
  it('keeps one token per openid under the legacy key format', async () => {
    const cache = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    const store = new WechatOAuthCacheStore(cache as any, 'weixin:wx1:oauth_openid', WECHAT_TOKEN_TTL_IN_SECONDS);
    const token = { access_token: 'oa', refresh_token: 'or', openid: 'o1', expires_in: 7200, scope: 'snsapi_userinfo', create_at: 1 };

    await store.set('o1', token);
    cache.get.mockResolvedValue(JSON.stringify(token));

    expect(cache.set).toHaveBeenCalledWith(
      'weixin:wx1:oauth_openid:o1:official_account:access_token',
      JSON.stringify(token),
      60 * 60 * 2
    );
    await expect(store.get('o1')).resolves.toEqual(token);
    expect(cache.get).toHaveBeenCalledWith('weixin:wx1:oauth_openid:o1:official_account:access_token');

    await store.set('o1', null);
    expect(cache.del).toHaveBeenCalledWith('weixin:wx1:oauth_openid:o1:official_account:access_token');
  });
});
