import { HttpStatus } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { WeixinAppTypeEnum } from 'src/weixin/weixin.type';
import { WeixinMiniProgramService } from '../weixin-mini-program/weixin-mini-program.service';
import { WeixinOfficialAccountOauthService } from '../weixin-official-account-oauth/weixin-official-account-oauth.service';
import { WeixinPlatformUser } from './weixin-platform-user.entity';
import { WeixinPlatformUserService } from './weixin-platform-user.service';

describe('WeixinPlatformUserService', () => {
  let repository: { findOne: Mock; findAndCount: Mock; delete: Mock; save: Mock };
  let weixinService: { findByAppid: Mock };
  let oauthService: { getOpenidAndUnionidByCode: Mock };
  let miniProgramService: { code2Session: Mock };
  let service: WeixinPlatformUserService;

  const OFFICIAL_ACCOUNT = { id: 'wx1', appid: 'wx1', appSecret: 'secret', appType: WeixinAppTypeEnum.OFFICIAL_ACCOUNT };
  const MINI_PROGRAM = { id: 'wx2', appid: 'wx2', appSecret: 'secret', appType: WeixinAppTypeEnum.MP };

  beforeEach(() => {
    repository = { findOne: vi.fn(), findAndCount: vi.fn(), delete: vi.fn(), save: vi.fn(arg => arg) };
    weixinService = { findByAppid: vi.fn() };
    oauthService = { getOpenidAndUnionidByCode: vi.fn() };
    miniProgramService = { code2Session: vi.fn() };
    service = new WeixinPlatformUserService(
      repository as any,
      weixinService as any,
      oauthService as any,
      miniProgramService as any
    );
  });

  describe('getByAppidAndCode', () => {
    it('resolves the identity of an official account through the oauth service', async () => {
      weixinService.findByAppid.mockResolvedValue(OFFICIAL_ACCOUNT);
      oauthService.getOpenidAndUnionidByCode.mockResolvedValue({ openid: 'o1', unionid: 'u1' });
      repository.findOne.mockResolvedValue({ id: 'p1', openid: 'o1', user: null });

      const result = await service.getByAppidAndCode('wx1', 'code');

      expect(oauthService.getOpenidAndUnionidByCode).toHaveBeenCalledWith('wx1', 'code');
      expect(miniProgramService.code2Session).not.toHaveBeenCalled();
      expect(result).toMatchObject({ id: 'p1', openid: 'o1', unionid: 'u1', weixin: OFFICIAL_ACCOUNT });
    });

    it('resolves the identity of a mini program through code2Session', async () => {
      weixinService.findByAppid.mockResolvedValue(MINI_PROGRAM);
      miniProgramService.code2Session.mockResolvedValue({ openid: 'o2', unionid: 'u2' });
      repository.findOne.mockResolvedValue({ id: 'p2', openid: 'o2', user: null });

      const result = await service.getByAppidAndCode('wx2', 'code');

      expect(miniProgramService.code2Session).toHaveBeenCalledWith('wx2', 'code');
      expect(result).toMatchObject({ id: 'p2', openid: 'o2', unionid: 'u2', weixin: MINI_PROGRAM });
    });

    it('rejects an app type that cannot log in', async () => {
      weixinService.findByAppid.mockResolvedValue({ ...OFFICIAL_ACCOUNT, appType: WeixinAppTypeEnum.WEB });

      const error = await service.getByAppidAndCode('wx1', 'code').catch(e => e);

      expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(error.getResponse()).toEqual({ message: 'appType:web 未支持', code: 120001 });
    });

    it('creates a new identity when the openid is seen for the first time', async () => {
      weixinService.findByAppid.mockResolvedValue(MINI_PROGRAM);
      miniProgramService.code2Session.mockResolvedValue({ openid: 'o-new', unionid: undefined });
      repository.findOne.mockResolvedValue(null);

      const result = await service.getByAppidAndCode('wx2', 'code');

      expect(result).toBeInstanceOf(WeixinPlatformUser);
      expect(result.openid).toBe('o-new');
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { openid: 'o-new' },
        relations: { user: true }
      });
    });

    it('reuses the existing identity of a known openid', async () => {
      weixinService.findByAppid.mockResolvedValue(MINI_PROGRAM);
      miniProgramService.code2Session.mockResolvedValue({ openid: 'o2', unionid: 'u2' });
      const existing = { id: 'p2', openid: 'o2', unionid: 'old', weixin: null, user: null };
      repository.findOne.mockResolvedValue(existing);

      const result = await service.getByAppidAndCode('wx2', 'code');

      expect(result).toBe(existing);
      expect(result.unionid).toBe('u2');
    });

    it('links the user that already owns the same unionid', async () => {
      weixinService.findByAppid.mockResolvedValue(MINI_PROGRAM);
      miniProgramService.code2Session.mockResolvedValue({ openid: 'o2', unionid: 'u2' });
      const identity = { id: 'p2', openid: 'o2', unionid: null, user: null };
      repository.findOne.mockImplementation(async ({ where }) => {
        if (where.openid === 'o2') return identity;
        if (where.unionid === 'u2') return { user: { id: 'user-1' } };
        return null;
      });

      const result = await service.getByAppidAndCode('wx2', 'code');

      expect(result.user).toEqual({ id: 'user-1' });
    });

    it('does not look up a user by an absent unionid', async () => {
      weixinService.findByAppid.mockResolvedValue(MINI_PROGRAM);
      miniProgramService.code2Session.mockResolvedValue({ openid: 'o2', unionid: undefined });
      repository.findOne.mockResolvedValue({ id: 'p2', openid: 'o2', user: null });

      await service.getByAppidAndCode('wx2', 'code');

      expect(repository.findOne).not.toHaveBeenCalledWith({
        where: { unionid: undefined },
        relations: { user: true }
      });
    });
  });

  describe('getUserByUnionid', () => {
    it('returns the user owning the unionid', async () => {
      repository.findOne.mockResolvedValue({ user: { id: 'user-1' } });

      await expect(service.getUserByUnionid('u1')).resolves.toEqual({ id: 'user-1' });
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { unionid: 'u1' },
        relations: { user: true }
      });
    });

    it('returns null when the unionid is unknown', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.getUserByUnionid('u1')).resolves.toBeNull();
    });
  });

  it('binds a user to a weixin identity', async () => {
    const identity = { id: 'p1', user: null };

    await service.bindUser(identity as any, { id: 'user-1' });

    expect(identity.user).toEqual({ id: 'user-1' });
    expect(repository.save).toHaveBeenCalledWith(identity);
  });

  it('lists the identities of a weixin app page by page', async () => {
    repository.findAndCount.mockResolvedValue([[{ id: 'p1' }], 1]);

    await expect(service.paginate({ pageNo: 1, pageSize: 10, weixinId: 'wx1' })).resolves.toEqual({
      list: [{ id: 'p1' }],
      count: 1
    });
    expect(repository.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { weixin: { id: 'wx1' } },
        skip: 0,
        take: 10,
        order: { createDate: 'DESC' },
        relations: { weixin: true }
      })
    );
  });
});
