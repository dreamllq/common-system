import { FindOperator } from 'typeorm';
import { ResourcesService } from 'src/resources/resources.service';
import { Role } from './role.entity';
import { RolesService } from './roles.service';

describe('RolesService', () => {
  let rolesRepository: { find: jest.Mock; findOne: jest.Mock; save: jest.Mock; delete: jest.Mock; count: jest.Mock };
  let resourcesService: { findByIds: jest.Mock };
  let service: RolesService;

  beforeEach(() => {
    rolesRepository = { find: jest.fn(), findOne: jest.fn(), save: jest.fn(arg => arg), delete: jest.fn(), count: jest.fn() };
    resourcesService = { findByIds: jest.fn() };
    service = new RolesService(rolesRepository as any, resourcesService as any);
  });

  it('finds roles with their resources', async () => {
    rolesRepository.find.mockResolvedValue([{ id: 'r1' }]);

    await expect(service.findAll()).resolves.toEqual([{ id: 'r1' }]);
    expect(rolesRepository.find).toHaveBeenCalledWith({ relations: { resources: true } });
  });

  it('creates a role with its resources and creator', async () => {
    resourcesService.findByIds.mockResolvedValue([{ id: 'res-1' }]);

    const role = await service.create({ name: 'editor', desc: 'edits content', resourceIds: ['res-1'] }, 'user-1');

    expect(resourcesService.findByIds).toHaveBeenCalledWith(['res-1']);
    expect(role).toBeInstanceOf(Role);
    expect(role).toMatchObject({ name: 'editor', desc: 'edits content' });
    expect(role.creator).toMatchObject({ id: 'user-1' });
    expect(role.resources).toEqual([{ id: 'res-1' }]);
  });

  it('updates the description and resources of a role', async () => {
    rolesRepository.findOne.mockResolvedValue({ id: 'r1', name: 'editor', desc: 'old' });
    resourcesService.findByIds.mockResolvedValue([{ id: 'res-2' }]);

    const role = await service.update('r1', { desc: 'new', resourceIds: ['res-2'] });

    expect(rolesRepository.findOne).toHaveBeenCalledWith({ where: { id: 'r1' }, relations: { resources: true } });
    expect(role).toMatchObject({ name: 'editor', desc: 'new', resources: [{ id: 'res-2' }] });
  });

  it('looks up roles by ids and tolerates a missing list', async () => {
    rolesRepository.find.mockResolvedValue([]);

    await service.findByIds(['r1', 'r2']);
    await service.findByIds(undefined);

    const first = rolesRepository.find.mock.calls[0][0].where.id;
    const second = rolesRepository.find.mock.calls[1][0].where.id;
    expect(first).toBeInstanceOf(FindOperator);
    expect(first).toMatchObject({ _type: 'in', _value: ['r1', 'r2'] });
    expect(second).toMatchObject({ _type: 'in', _value: [] });
  });

  it('paginates roles by a partial name match', async () => {
    rolesRepository.find.mockResolvedValue([{ id: 'r1' }]);
    rolesRepository.count.mockResolvedValue(1);

    await expect(service.paginate({ pageNo: 2, pageSize: 5 }, { name: 'ed' })).resolves.toEqual({
      list: [{ id: 'r1' }],
      count: 1
    });

    const query = rolesRepository.find.mock.calls[0][0];
    expect(query.where.name).toMatchObject({ _type: 'like', _value: '%ed%' });
    expect(query.skip).toBe(5);
    expect(query.take).toBe(5);
    expect(rolesRepository.count).toHaveBeenCalledWith({ where: { name: query.where.name } });
  });

  it('deletes a role by id', async () => {
    rolesRepository.delete.mockResolvedValue({ affected: 1 });

    await expect(service.remove('r1')).resolves.toEqual({ affected: 1 });
    expect(rolesRepository.delete).toHaveBeenCalledWith('r1');
  });
});
