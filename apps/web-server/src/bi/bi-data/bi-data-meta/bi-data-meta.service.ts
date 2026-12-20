import { CreateBiDataMetaDto } from './dto/create-bi-data-meta.dto';
import { UpdateBiDataMetaDto } from './dto/update-bi-data-meta.dto';
import { BiDataMeta } from './entities/bi-data-meta.entity';
import { Injectable } from '@nestjs/common';
import { Like, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { IPaginationOptions } from 'src/types';
import { DataScopeService, type ScopeConstraint } from 'src/iam/authz/data-scope.service';
import type { AuthenticatedRequest } from 'src/iam/guards/request-guards';

@Injectable()
export class BiDataMetaService {
  constructor(
      @InjectRepository(BiDataMeta)
      private biDataMetaRepository: Repository<BiDataMeta>,
      private readonly dataScope: DataScopeService
  ) {}
  async findAll(request?: AuthenticatedRequest): Promise<BiDataMeta[]> {
    const where = this.dataScope.where(await this.dataScope.of(request), {});
    return this.biDataMetaRepository.find({ relations: { creator: true }, ...(Array.isArray(where) ? { where } : {}) });
  }
  
  create(data:{name: string, desc:string, creatorId: string}) {
    return this.biDataMetaRepository.insert({
      name: data.name,
      desc: data.desc,
      creator: { id: data.creatorId }
    });
  }
  
  async remove(id:string, request?: AuthenticatedRequest) {
    await this.assertWithin(id, request);
    return this.biDataMetaRepository.delete(id);
  }
  
  async findOne(id: string, request?: AuthenticatedRequest) {
    const constraint = await this.dataScope.of(request);
    const record = await this.biDataMetaRepository.findOne({
      where: { id },
      relations: {
        creator: true,
        structs: true,
        rule: { excelFile: true }
      },
      order: { structs: { createDate: 'ASC' } }
    });
    this.dataScope.assertWithin(constraint, record);
    return record;
  }
  
  async update(id:string, data:UpdateBiDataMetaDto, request?: AuthenticatedRequest) {
    await this.assertWithin(id, request);
    return this.biDataMetaRepository.update(id, {
      name: data.name,
      desc: data.desc 
    });
  }
  
  async paginate(options: IPaginationOptions, filter: { name: string, creatorId?: string }, request?: AuthenticatedRequest) {
    const where: Parameters<typeof this.biDataMetaRepository.findAndCount>[0]['where'] = { name: Like(`%${filter.name}%`) };
    if (filter.creatorId) {
      where.creator = { id: filter.creatorId }; 
    }
    const [list, count] = await this.biDataMetaRepository.findAndCount({
      where: this.dataScope.where(await this.dataScope.of(request), where),
      order: { createDate: 'DESC' },
      skip: (options.pageNo - 1) * options.pageSize,
      take: options.pageSize,
      relations: { creator: true }
    });
    return {
      list,
      count 
    };
  }

  private async assertWithin(id: string, request?: AuthenticatedRequest): Promise<void> {
    const constraint = await this.dataScope.of(request);
    if (constraint.all) {
      return;
    }
    const record = await this.biDataMetaRepository.findOne({ where: { id }, relations: { creator: true } });
    this.dataScope.assertWithin(constraint, record);
  }
}
