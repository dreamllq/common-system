import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from 'src/users/user.entity';
import { Department } from './department.entity';
import type { DepartmentCreateDto } from './dtos/create.dto';
import type { DepartmentUpdateDto } from './dtos/update.dto';

const bySort = (a: Department, b: Department) =>
  a.sort - b.sort || a.name.localeCompare(b.name, 'zh-Hans-CN');

const flatten = (nodes: Department[]): Department[] =>
  nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);

const parentIdOf = (department: Department): string | null =>
  department.parent?.id ?? null;

type DepartmentRef = Pick<Department, 'id' | 'name'>;

@Injectable()
export class DepartmentService {
  constructor(
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  async findTree(): Promise<Department[]> {
    const all = await this.loadAll();
    const counts = await this.countMembers(
      all.map((department) => department.id),
    );
    const byParent = new Map<string | null, Department[]>();
    for (const department of all) {
      department.memberCount = counts.get(department.id) ?? 0;
      const siblings = byParent.get(parentIdOf(department)) ?? [];
      siblings.push(department);
      byParent.set(parentIdOf(department), siblings);
    }
    return this.assemble(byParent, byParent.get(null) ?? [], null);
  }

  async findAll(): Promise<Department[]> {
    const byParent = new Map<string | null, Department[]>();
    for (const department of await this.loadAll()) {
      const siblings = byParent.get(parentIdOf(department)) ?? [];
      siblings.push(department);
      byParent.set(parentIdOf(department), siblings);
    }
    return flatten(this.assemble(byParent, byParent.get(null) ?? [], null));
  }

  findOne(id: string): Promise<Department | null> {
    return this.departments.findOne({
      where: { id },
      relations: { parent: true },
    });
  }

  async assertAssignable(id: string): Promise<Department> {
    const department = await this.findOne(id);
    if (!department) {
      throw new BadRequestException({ message: '部门不存在' });
    }
    if (!department.isActive) {
      throw new BadRequestException({
        message: '部门已停用，不能再归入成员或下级部门',
      });
    }
    return department;
  }

  async assertExist(ids: string[]): Promise<void> {
    const wanted = [...new Set(ids)];
    if (wanted.length === 0) {
      return;
    }
    const departments = await this.departments.find({ where: { id: In(wanted) }, select: { id: true } });
    const missing = wanted.filter(id => !departments.some(department => department.id === id));
    if (missing.length > 0) {
      throw new BadRequestException({ message: `部门不存在：${missing.join('、')}` });
    }
  }

  async create(dto: DepartmentCreateDto): Promise<Department> {
    const parent = dto.parentId
      ? await this.assertAssignable(dto.parentId)
      : null;
    await this.assertNameFree(dto.name, parent?.id ?? null);
    return this.departments.save(
      this.departments.create({
        name: dto.name.trim(),
        sort: dto.sort ?? 0,
        areaCode: dto.areaCode?.trim() || null,
        parent,
      }),
    );
  }

  async update(id: string, dto: DepartmentUpdateDto): Promise<Department> {
    const department = await this.findOne(id);
    if (!department) {
      throw new BadRequestException({ message: '部门不存在' });
    }
    const currentParentId = parentIdOf(department);
    let parent = department.parent;
    if (dto.parentId !== undefined && dto.parentId !== currentParentId) {
      if (dto.parentId === id) {
        throw new BadRequestException({
          message: '不能把部门移动到它自己下面',
        });
      }
      parent = dto.parentId ? await this.assertAssignable(dto.parentId) : null;
      if (
        parent &&
        (await this.descendantsOf(id)).some((node) => node.id === dto.parentId)
      ) {
        throw new BadRequestException({
          message: '不能把部门移动到它自己的下级部门下面',
        });
      }
    }
    if (dto.name !== undefined) {
      await this.assertNameFree(dto.name, parent?.id ?? null, id);
      department.name = dto.name.trim();
    }
    if (dto.sort !== undefined) {
      department.sort = dto.sort;
    }
    if (dto.areaCode !== undefined) {
      department.areaCode = dto.areaCode?.trim() || null;
    }
    if (dto.isActive !== undefined) {
      department.isActive = dto.isActive;
    }
    department.parent = parent;
    return this.departments.save(department);
  }

  async remove(id: string): Promise<void> {
    const department = await this.findOne(id);
    if (!department) {
      throw new BadRequestException({ message: '部门不存在' });
    }
    if ((await this.descendantsOf(id)).length > 0) {
      throw new BadRequestException({
        message: '请先删除或移走该部门的下级部门',
      });
    }
    if ((await this.users.count({ where: { deptId: id } })) > 0) {
      throw new BadRequestException({
        message: '请先把该部门的成员移到其他部门',
      });
    }
    await this.departments.delete(id);
  }

  async descendantsOf(id: string): Promise<Department[]> {
    const childrenOf = new Map<string | null, Department[]>();
    for (const department of await this.loadAll()) {
      const siblings = childrenOf.get(parentIdOf(department)) ?? [];
      siblings.push(department);
      childrenOf.set(parentIdOf(department), siblings);
    }
    const result: Department[] = [];
    const walk = (parentId: string) => {
      for (const child of childrenOf.get(parentId) ?? []) {
        result.push(child);
        walk(child.id);
      }
    };
    walk(id);
    return result;
  }

  private async loadAll(): Promise<Department[]> {
    const departments = await this.departments.find({
      relations: { parent: true },
    });
    return departments.sort(bySort);
  }

  private assemble(
    byParent: Map<string | null, Department[]>,
    nodes: Department[],
    parent: DepartmentRef | null,
  ): Department[] {
    return nodes.map((node) => {
      node.parent = parent as Department;
      node.children = this.assemble(byParent, byParent.get(node.id) ?? [], {
        id: node.id,
        name: node.name,
      });
      return node;
    });
  }

  private async assertNameFree(
    name: string,
    parentId: string | null,
    exceptId?: string,
  ): Promise<void> {
    const wanted = name.trim();
    const taken = (await this.loadAll()).some(
      (department) =>
        department.id !== exceptId &&
        department.name === wanted &&
        parentIdOf(department) === parentId,
    );
    if (taken) {
      throw new BadRequestException({ message: '同一上级下已存在同名部门' });
    }
  }

  private async countMembers(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows: { deptId: string; count: string }[] = await this.users
      .createQueryBuilder('user')
      .select('user.deptId', 'deptId')
      .addSelect('COUNT(*)', 'count')
      .where('user.deptId IN (:...ids)', { ids })
      .groupBy('user.deptId')
      .getRawMany();
    return new Map(rows.map((row) => [row.deptId, Number(row.count)]));
  }
}
