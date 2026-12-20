import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IPaginationOptions, IPaginationResult } from 'src/types';
import { DeleteResult, In, InsertResult, Like, Repository, UpdateResult } from 'typeorm';
import { CreateResourceDto } from './dtos/create-resource.dto';
import { UpdatePartialResourceDto } from './dtos/update-partial-resource.dto';
import { UpdateResourceDto } from './dtos/update-resource.dto';
import { Resource } from './resource.entity';
import { PermissionCacheService } from 'src/iam/authz/permission-cache.service';
import { moduleOf } from 'src/iam/authz/permission-catalogue';

const withModule = <T extends { key?: string }>(patch: T): T => (patch.key === undefined ? patch : { ...patch, module: moduleOf(patch.key) });

@Injectable()
export class ResourcesService {
  constructor(
    @InjectRepository(Resource)
    private resourceRepository: Repository<Resource>,
    private readonly permissionCache: PermissionCacheService
  ) {}

  findAll(): Promise<Resource[]> {
    return this.resourceRepository.find();
  }

  findByIds(ids) {
    return this.resourceRepository.find({ where: { id: In(ids || []) } });
  }

  findOne(id:string): Promise<Resource> {
    return this.resourceRepository.findOneBy({ id });
  }

  create(resource:CreateResourceDto): Promise<InsertResult> {
    return this.resourceRepository.insert(withModule(resource));  
  }

  async remove(id:string): Promise<DeleteResult> {
    const resource = await this.resourceRepository.findOneBy({ id });
    if (resource?.source === 'code') {
      throw new BadRequestException({ message: '代码声明的权限不能删除' });
    }
    const result = await this.resourceRepository.delete(id);
    await this.permissionCache.invalidateAll();
    return result;
  }

  async update(id:string, resource: UpdateResourceDto): Promise<UpdateResult> {
    await this.assertKeyEditable(id, resource.key);
    const result = await this.resourceRepository.update({ id: id }, withModule(resource));
    await this.permissionCache.invalidateAll();
    return result;
  }

  async updatePartial(id, resource:UpdatePartialResourceDto): Promise<UpdateResult> {
    await this.assertKeyEditable(id, resource.key);
    const result = await this.resourceRepository.update({ id: id }, withModule(resource));
    await this.permissionCache.invalidateAll();
    return result;
  }

  private async assertKeyEditable(id: string, key?: string) {
    if (key === undefined) {
      return;
    }
    const existing = await this.resourceRepository.findOneBy({ id });
    if (existing?.source === 'code' && existing.key !== key) {
      throw new BadRequestException({ message: '代码声明的权限不能修改 key' });
    }
  }

  async paginate(options: IPaginationOptions, filter): Promise<IPaginationResult<Resource>> {
    const list = await this.resourceRepository.find({
      where: { name: Like(`%${ filter.name }%`) },
      order: { createDate: 'DESC' },
      skip: (options.pageNo - 1) * options.pageSize,
      take: options.pageSize
    });

    const count = await this.resourceRepository.count({ where: { name: Like(`%${ filter.name }%`) } });

    return {
      list,
      count 
    };
  }
}
