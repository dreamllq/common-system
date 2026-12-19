import { describe, expect, it, vi } from 'vitest';
import { beforeEach } from 'vitest';
import { CustomCacheService } from './custom-cache.service';

describe('CustomCacheService', () => {
  let cacheManager: { set: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn>; del: ReturnType<typeof vi.fn> };
  let service: CustomCacheService;

  beforeEach(() => {
    cacheManager = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    service = new CustomCacheService(cacheManager as never);
  });

  it('converts the ttl from seconds to the milliseconds cache-manager expects', async () => {
    await service.set('sms:13800000000:login', '123456', 5 * 60);

    expect(cacheManager.set).toHaveBeenCalledWith('sms:13800000000:login', '123456', 5 * 60 * 1000);
  });

  it('leaves the ttl to the store default when none is given', async () => {
    await service.set('key', { a: 1 });

    expect(cacheManager.set).toHaveBeenCalledWith('key', { a: 1 });
  });

  it('reads and deletes keys', async () => {
    cacheManager.get.mockResolvedValue('value');

    await expect(service.get('key')).resolves.toBe('value');
    await service.del('key');

    expect(cacheManager.get).toHaveBeenCalledWith('key');
    expect(cacheManager.del).toHaveBeenCalledWith('key');
  });
});
