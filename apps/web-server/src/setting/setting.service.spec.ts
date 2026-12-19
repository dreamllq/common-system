import { SettingService } from './setting.service';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';

describe('SettingService', () => {
  let settingRepository: { findOneBy: Mock; insert: Mock; update: Mock };
  let service: SettingService;

  beforeEach(() => {
    settingRepository = { findOneBy: vi.fn(), insert: vi.fn(), update: vi.fn() };
    service = new SettingService(settingRepository as any);
  });

  it('reads a setting by key', async () => {
    settingRepository.findOneBy.mockResolvedValue({ id: 's1', key: 'SMS_PLATFORM', value: 'aliyun' });

    await expect(service.get('SMS_PLATFORM')).resolves.toMatchObject({ value: 'aliyun' });
    expect(settingRepository.findOneBy).toHaveBeenCalledWith({ key: 'SMS_PLATFORM' });
  });

  it('inserts a setting that does not exist yet', async () => {
    settingRepository.findOneBy.mockResolvedValue(null);

    await service.set('SMS_PLATFORM', 'aliyun');

    expect(settingRepository.insert).toHaveBeenCalledWith({ key: 'SMS_PLATFORM', value: 'aliyun' });
    expect(settingRepository.update).not.toHaveBeenCalled();
  });

  it('updates an existing setting in place', async () => {
    settingRepository.findOneBy.mockResolvedValue({ id: 's1', key: 'SMS_PLATFORM', value: 'old' });

    await service.set('SMS_PLATFORM', 'aliyun');

    expect(settingRepository.update).toHaveBeenCalledWith('s1', { value: 'aliyun' });
    expect(settingRepository.insert).not.toHaveBeenCalled();
  });

  it('reads and writes several settings at once', async () => {
    settingRepository.findOneBy.mockResolvedValue({ id: 's1' });

    await expect(service.getItems(['A', 'B'])).resolves.toEqual([{ id: 's1' }, { id: 's1' }]);
    expect(settingRepository.findOneBy).toHaveBeenNthCalledWith(1, { key: 'A' });
    expect(settingRepository.findOneBy).toHaveBeenNthCalledWith(2, { key: 'B' });

    await service.setItems([{ key: 'A', value: '1' }, { key: 'B', value: '2' }]);

    expect(settingRepository.update).toHaveBeenNthCalledWith(1, 's1', { value: '1' });
    expect(settingRepository.update).toHaveBeenNthCalledWith(2, 's1', { value: '2' });
  });
});
