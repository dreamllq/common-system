import { CustomCacheService } from 'src/custom-cache/custom-cache.service';
import type { WechatOAuthToken, WechatOAuthTokenStore, WechatStore } from './wechat-open-api.client';

export const WECHAT_TOKEN_TTL_IN_SECONDS = 60 * 60 * 2;

async function readJson<T>(cache: CustomCacheService, key: string): Promise<T | undefined> {
  const raw = await cache.get(key);
  if (!raw) {
    return undefined;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

class WechatCacheStoreBase<T> {
  constructor(
    protected readonly cache: CustomCacheService,
    protected readonly ttlInSeconds: number
  ) {}

  protected async read(key: string): Promise<T | undefined> {
    return readJson<T>(this.cache, key);
  }

  protected async write(key: string, value: T | null): Promise<void> {
    if (value === null || value === undefined) {
      await this.cache.del(key);
      return;
    }
    await this.cache.set(key, JSON.stringify(value), this.ttlInSeconds);
  }
}

export class WechatCacheStore<T> extends WechatCacheStoreBase<T> implements WechatStore<T> {
  constructor(cache: CustomCacheService, private readonly key: string, ttlInSeconds: number) {
    super(cache, ttlInSeconds);
  }

  get(): Promise<T | undefined> {
    return this.read(this.key);
  }

  set(value: T | null): Promise<void> {
    return this.write(this.key, value);
  }
}

export class WechatOAuthCacheStore extends WechatCacheStoreBase<WechatOAuthToken> implements WechatOAuthTokenStore {
  constructor(cache: CustomCacheService, private readonly keyPrefix: string, ttlInSeconds: number) {
    super(cache, ttlInSeconds);
  }

  private key(openid: string): string {
    return `${this.keyPrefix}:${openid}:official_account:access_token`;
  }

  get(openid: string): Promise<WechatOAuthToken | undefined> {
    return this.read(this.key(openid));
  }

  set(openid: string, token: WechatOAuthToken | null): Promise<void> {
    return this.write(this.key(openid), token);
  }
}
