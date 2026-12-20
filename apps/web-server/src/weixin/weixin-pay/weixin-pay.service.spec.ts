import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { WeixinPayService } from './weixin-pay.service';

describe('WeixinPayService', () => {
  let repository: { insert: Mock; update: Mock; delete: Mock; findOneBy: Mock; find: Mock; findAndCount: Mock };
  let service: WeixinPayService;

  beforeEach(() => {
    repository = { insert: vi.fn().mockResolvedValue({ identifiers: [{ id: 'p1' }] }), update: vi.fn(), delete: vi.fn(), findOneBy: vi.fn(), find: vi.fn().mockResolvedValue([]), findAndCount: vi.fn().mockResolvedValue([[], 0]) };
    service = new WeixinPayService(repository as any);
  });

  it('stores the v3 credentials together with the merchant', async () => {
    await service.create({
      name: '商城',
      mchid: '1900009191',
      notifyUrl: 'https://a.test/notify',
      apiV3Key: 'k'.repeat(32),
      serialNo: 'SERIAL-1',
      privateKey: 'file-private',
      platformSerial: 'PUB_KEY_ID_1',
      platformPublicKey: 'file-platform'
    });

    expect(repository.insert).toHaveBeenCalledWith({
      name: '商城',
      mchid: '1900009191',
      notifyUrl: 'https://a.test/notify',
      apiV3Key: 'k'.repeat(32),
      serialNo: 'SERIAL-1',
      privateKey: 'file-private',
      platformSerial: 'PUB_KEY_ID_1',
      platformPublicKey: 'file-platform'
    });
  });

  it('leaves fields out of an update when they are not supplied', async () => {
    await service.update('p1', { name: '新名称', privateKey: undefined, platformPublicKey: 'file-2' });

    expect(repository.update).toHaveBeenCalledWith('p1', { name: '新名称', platformPublicKey: 'file-2' });
  });

  it('never writes fields that are not part of the configuration', async () => {
    await service.update('p1', { id: 'hacked', createDate: new Date(), name: 'x' } as any);

    expect(repository.update).toHaveBeenCalledWith('p1', { name: 'x' });
  });

  it('finds merchants by id and by mchid and pages them', async () => {
    await service.findOne('p1');
    await service.findOneByMchid('1900009191');
    await service.findAll();
    await service.paginate({ pageNo: 2, pageSize: 5 });

    expect(repository.findOneBy).toHaveBeenNthCalledWith(1, { id: 'p1' });
    expect(repository.findOneBy).toHaveBeenNthCalledWith(2, { mchid: '1900009191' });
    expect(repository.findAndCount).toHaveBeenCalledWith({ order: { createDate: 'DESC' }, skip: 5, take: 5 });
    await service.remove('p1');
    expect(repository.delete).toHaveBeenCalledWith('p1');
  });
});
