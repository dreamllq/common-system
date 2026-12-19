import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { WeixinOfficialAccountConfigService } from './weixin-official-account-config.service';

describe('WeixinOfficialAccountConfigService', () => {
  let repository: { findOne: Mock; create: Mock; save: Mock; update: Mock };
  let service: WeixinOfficialAccountConfigService;

  beforeEach(() => {
    repository = { findOne: vi.fn(), create: vi.fn(), save: vi.fn(), update: vi.fn() };
    service = new WeixinOfficialAccountConfigService(repository as any);
  });

  it('returns the existing config of an app', async () => {
    const existing = { id: 'c1', token: 'token' };
    repository.findOne.mockResolvedValue(existing);

    await expect(service.getAndCreateByWeixin('w1')).resolves.toEqual(existing);
    expect(repository.findOne).toHaveBeenCalledWith({ where: { weixin: { id: 'w1' } } });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('creates the config on first use and returns the saved row with its id', async () => {
    repository.findOne.mockResolvedValue(null);
    repository.create.mockImplementation(data => data);
    repository.save.mockImplementation(async data => ({ id: 'generated', ...data }));

    await expect(service.getAndCreateByWeixin('w1')).resolves.toEqual({ id: 'generated', weixin: { id: 'w1' } });
    expect(repository.create).toHaveBeenCalledWith({ weixin: { id: 'w1' } });
    expect(repository.save).toHaveBeenCalledWith({ weixin: { id: 'w1' } });
  });

  it('looks the config up by app id and updates it', async () => {
    repository.findOne.mockResolvedValue({ id: 'c1' });
    repository.update.mockResolvedValue({ affected: 1 });

    await expect(service.getByWeixinId('w1')).resolves.toEqual({ id: 'c1' });
    await service.update('c1', { token: 't', encodingAesKey: 'k', checkSignature: true });

    expect(repository.update).toHaveBeenCalledWith('c1', { token: 't', encodingAesKey: 'k', checkSignature: true });
  });
});
