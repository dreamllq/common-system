import { ResourcesService } from 'src/resources/resources.service';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { SessionService } from './session.service';

describe('SessionService', () => {
  let usersService: { findOne: Mock };
  let resourcesService: { findAll: Mock };
  let service: SessionService;

  beforeEach(() => {
    usersService = { findOne: vi.fn() };
    resourcesService = { findAll: vi.fn() };
    service = new SessionService(usersService as any, resourcesService as any);
  });

  it('loads the login user together with the linked weixin identities', async () => {
    usersService.findOne.mockResolvedValue({ id: 'u1' });

    await expect(service.getLoginUser('u1')).resolves.toEqual({ id: 'u1' });
    expect(usersService.findOne).toHaveBeenCalledWith('u1', {
      relations: { weixinPlatformUsers: { weixin: true }, dept: true }
    });
  });

  it('grants a super administrator every resource key', async () => {
    usersService.findOne.mockResolvedValue({ id: 'u1', isSuper: true, roles: [] });
    resourcesService.findAll.mockResolvedValue([{ key: 'users_read' }, { key: 'roles_read' }]);

    await expect(service.getResources('u1')).resolves.toEqual(['users_read', 'roles_read']);
  });

  it('unions the resource keys of all roles of a regular user', async () => {
    usersService.findOne.mockResolvedValue({
      id: 'u2',
      isSuper: false,
      roles: [
        { resources: [{ key: 'users_read' }, { key: 'users_write' }] },
        { resources: [{ key: 'users_read' }, { key: 'roles_read' }] }
      ]
    });

    await expect(service.getResources('u2')).resolves.toEqual(['users_read', 'users_write', 'roles_read']);
    expect(resourcesService.findAll).not.toHaveBeenCalled();
  });
});
