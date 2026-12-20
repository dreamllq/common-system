import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { AccountKind } from '../../auth-policy';
import { Role } from 'src/roles/role.entity';
import { User } from 'src/users/user.entity';
import { IamSystem, type SystemKind } from './iam-system.entity';

export const SYSTEM_CONSOLE = 'console';
export const SYSTEM_CLIENT = 'client';

export const SYSTEM_DENIED_CODE = 11027;

export const BUILTIN_SYSTEMS: {
  code: string;
  name: string;
  kind: SystemKind;
  desc: string;
}[] = [
  {
    code: SYSTEM_CONSOLE,
    name: '控制台',
    kind: 'console',
    desc: '后台管理控制台',
  },
  {
    code: SYSTEM_CLIENT,
    name: '客户端',
    kind: 'client',
    desc: '小程序与 H5 等面向客户的入口',
  },
];

export const defaultSystemCodes = (kind: AccountKind): string[] =>
  kind === 'staff' ? [SYSTEM_CONSOLE, SYSTEM_CLIENT] : [SYSTEM_CLIENT];

@Injectable()
export class SystemService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SystemService.name);

  constructor(
    @InjectRepository(IamSystem)
    private readonly systems: Repository<IamSystem>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Role)
    private readonly roles: Repository<Role>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.ensureBuiltins();
    } catch (error) {
      this.logger.error(
        `systems: built in systems could not be ensured: ${String(error)}`,
      );
    }
  }

  async ensureBuiltins(): Promise<number> {
    let ensured = 0;
    for (const builtin of BUILTIN_SYSTEMS) {
      if (!(await this.systems.findOne({ where: { code: builtin.code } }))) {
        await this.systems.save(
          this.systems.create({ ...builtin, isActive: true, builtin: true }),
        );
        ensured += 1;
      }
    }
    return ensured;
  }

  findAll(): Promise<IamSystem[]> {
    return this.systems.find({ order: { builtin: 'DESC', createDate: 'ASC' } });
  }

  findOne(id: string): Promise<IamSystem | null> {
    return this.systems.findOne({ where: { id } });
  }

  findByCode(code: string): Promise<IamSystem | null> {
    return this.systems.findOne({ where: { code } });
  }

  async create(dto: {
    code: string;
    name: string;
    kind: SystemKind;
    desc?: string;
  }): Promise<IamSystem> {
    if (dto.kind !== 'external') {
      throw new BadRequestException({
        message: '只能新增外部系统，控制台与客户端是内置系统',
      });
    }
    if (await this.findByCode(dto.code)) {
      throw new BadRequestException({ message: `系统代码 ${dto.code} 已存在` });
    }
    return this.systems.save(
      this.systems.create({
        code: dto.code,
        name: dto.name,
        kind: dto.kind,
        desc: dto.desc ?? '',
        isActive: true,
        builtin: false,
      }),
    );
  }

  async update(
    id: string,
    dto: { name?: string; desc?: string; isActive?: boolean },
  ): Promise<IamSystem> {
    const system = await this.findOne(id);
    if (!system) {
      throw new BadRequestException({ message: '系统不存在' });
    }
    if (
      system.builtin &&
      system.code === SYSTEM_CONSOLE &&
      dto.isActive === false
    ) {
      throw new BadRequestException({ message: '控制台不能停用' });
    }
    if (dto.name !== undefined) {
      system.name = dto.name;
    }
    if (dto.desc !== undefined) {
      system.desc = dto.desc;
    }
    if (dto.isActive !== undefined) {
      system.isActive = dto.isActive;
    }
    return this.systems.save(system);
  }

  async remove(id: string): Promise<void> {
    const system = await this.findOne(id);
    if (!system) {
      throw new BadRequestException({ message: '系统不存在' });
    }
    if (system.builtin) {
      throw new ForbiddenException({ message: '内置系统不能删除' });
    }
    if ((await this.roles.count({ where: { system: { id } } })) > 0) {
      throw new BadRequestException({
        message: '仍有角色属于这个系统，请先改掉角色的归属',
      });
    }
    if ((await this.users.count({ where: { systems: { id } } })) > 0) {
      throw new BadRequestException({
        message: '仍有账号可以登录这个系统，请先收回这些授权',
      });
    }
    await this.systems.delete(id);
  }

  async assertUsable(codes: string[]): Promise<IamSystem[]> {
    const wanted = [...new Set(codes)];
    const found =
      wanted.length > 0
        ? await this.systems.find({ where: { code: In(wanted) } })
        : [];
    const usable = found.filter((system) => system.isActive);
    const missing = wanted.filter(
      (code) => !usable.some((system) => system.code === code),
    );
    if (missing.length > 0) {
      throw new BadRequestException({
        message: `系统不存在或已停用：${missing.join('、')}`,
      });
    }
    return usable;
  }

  async grantsOf(userId: string): Promise<IamSystem[]> {
    const user = await this.users.findOne({
      where: { id: userId },
      relations: { systems: true },
    });
    return (user?.systems ?? []).filter((system) => system.isActive);
  }

  async setGrants(userId: string, codes: string[]): Promise<IamSystem[]> {
    const systems = await this.assertUsable(codes);
    const user = await this.users.findOne({
      where: { id: userId },
      relations: { systems: true },
    });
    if (!user) {
      throw new BadRequestException({ message: '用户不存在' });
    }
    user.systems = systems;
    await this.users.save(user);
    return systems;
  }

  async grantDefaults(userId: string, kind: AccountKind): Promise<IamSystem[]> {
    return this.setGrants(userId, defaultSystemCodes(kind));
  }

  async resolveTarget(
    userId: string,
    requested: string | undefined,
    preferred: string[] = [SYSTEM_CONSOLE, SYSTEM_CLIENT],
  ): Promise<IamSystem> {
    const user = await this.users.findOne({
      where: { id: userId },
      select: { id: true, isSuper: true },
      relations: { systems: true },
    });
    const grants = (user?.systems ?? []).filter((system) => system.isActive);
    if (requested) {
      const match =
        user?.isSuper === true
          ? await this.findByCode(requested)
          : grants.find((system) => system.code === requested);
      if (!match || !match.isActive) {
        throw this.denied(requested);
      }
      return match;
    }
    const fallback =
      grants.find((system) => system.code === preferred[0]) ??
      grants.find((system) => system.code === preferred[1]);
    if (fallback) {
      return fallback;
    }
    if (user?.isSuper === true) {
      const console_ = await this.findByCode(SYSTEM_CONSOLE);
      if (console_?.isActive) {
        return console_;
      }
    }
    throw new HttpException(
      {
        message: '账号没有可以登录的系统，请联系管理员授权',
        code: SYSTEM_DENIED_CODE,
      },
      HttpStatus.FORBIDDEN,
    );
  }

  private denied(code: string): HttpException {
    return new HttpException(
      { message: `账号无权访问系统「${code}」`, code: SYSTEM_DENIED_CODE },
      HttpStatus.FORBIDDEN,
    );
  }
}
