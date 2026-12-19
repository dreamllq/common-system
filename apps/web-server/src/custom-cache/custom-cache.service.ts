import { Cache } from 'cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';

const SECONDS_TO_MS = 1000;

@Injectable()
export class CustomCacheService {
  constructor(@Inject(CACHE_MANAGER) private cacheManager: Cache) {}

  async set(key, value, ttlInSeconds?: number) {
    if (ttlInSeconds === undefined) {
      return this.cacheManager.set(key, value);
    }
    return this.cacheManager.set(key, value, ttlInSeconds * SECONDS_TO_MS);
  }

  async get(key): Promise<string> {
    return this.cacheManager.get(key);
  }

  async del(key) {
    return this.cacheManager.del(key);
  }
}
