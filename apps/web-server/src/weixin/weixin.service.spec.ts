import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { WeixinService } from './weixin.service';
import { WeixinAppTypeEnum } from './weixin.type';

describe('WeixinService', () => {
  let repository: { find: Mock; findAndCount: Mock; findOne: Mock; insert: Mock; update: Mock; delete: Mock };
  let service: WeixinService;

  beforeEach(() => {
    repository = { find: vi.fn().mockResolvedValue([]), findAndCount: vi.fn().mockResolvedValue([[], 0]), findOne: vi.fn().mockResolvedValue({ id: 'w1' }), insert: vi.fn(), update: vi.fn(), delete: vi.fn() };
    service = new WeixinService(repository as any);
  });

  it('filters by the app type when one is given', async () => {
    await service.find(WeixinAppTypeEnum.OFFICIAL_ACCOUNT);

    expect(repository.find).toHaveBeenCalledWith({ where: { appType: WeixinAppTypeEnum.OFFICIAL_ACCOUNT } });
  });

  it('returns every app when no type is given', async () => {
    await expect(service.find()).resolves.toEqual([]);
    await service.find(undefined);

    expect(repository.find).toHaveBeenCalledWith({ where: {} });
  });

  it('looks apps up by id and by appid', async () => {
    await service.findOne('w1');
    await service.findByAppid('wx1');

    expect(repository.findOne).toHaveBeenNthCalledWith(1, { where: { id: 'w1' } });
    expect(repository.findOne).toHaveBeenNthCalledWith(2, { where: { appid: 'wx1' } });
  });

  it('inserts, updates and deletes apps', async () => {
    await service.create({ name: '商城', appid: 'wx1', appSecret: 's', appType: WeixinAppTypeEnum.MP });
    await service.update('w1', { appSecret: 's2', appType: WeixinAppTypeEnum.APP });
    await service.remove('w1');

    expect(repository.insert).toHaveBeenCalledWith({ name: '商城', appid: 'wx1', appSecret: 's', appType: WeixinAppTypeEnum.MP });
    expect(repository.update).toHaveBeenCalledWith('w1', { appSecret: 's2', appType: WeixinAppTypeEnum.APP });
    expect(repository.delete).toHaveBeenCalledWith('w1');
  });

  it('paginates by name', async () => {
    repository.findAndCount.mockResolvedValue([[{ id: 'w1' }], 1]);

    await expect(service.paginate({ pageNo: 2, pageSize: 10 }, { name: '商城' })).resolves.toEqual({ list: [{ id: 'w1' }], count: 1 });
    expect(repository.findAndCount).toHaveBeenCalledWith({
      where: { name: expect.objectContaining({ _type: 'like', _value: '%商城%' }) },
      order: { createDate: 'DESC' },
      skip: 10,
      take: 10
    });
  });
});
