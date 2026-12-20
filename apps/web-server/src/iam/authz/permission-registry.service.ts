import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Resource } from 'src/resources/resource.entity';
import { moduleOf, permissionName } from './permission-catalogue';
import { RouteInventoryService } from './route-inventory.service';
import { FIELD_PERMISSIONS } from './sensitive-fields';

export interface RegistrySyncResult {
  declared: number;
  added: number;
  stale: number;
}

const AUTO_REGISTERED_DESC = '由代码中的权限声明自动登记';

@Injectable()
export class PermissionRegistryService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PermissionRegistryService.name);

  constructor(
    private readonly inventory: RouteInventoryService,
    @InjectRepository(Resource)
    private readonly repository: Repository<Resource>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const result = await this.synchronize();
      if (result.declared > 0) {
        this.logger.log(
          `permission registry: ${result.declared} permission keys declared in code, ${result.added} added, ${result.stale} no longer declared`,
        );
      }
    } catch (error) {
      this.logger.error(
        `permission registry: synchronization failed, retry with POST /authz/permissions/sync: ${String(error)}`,
      );
    }
  }

  async synchronize(): Promise<RegistrySyncResult> {
    const declared = [...new Set([...this.inventory.declaredPermissions(), ...FIELD_PERMISSIONS])].sort();
    const existing = await this.repository.find({
      select: { key: true, name: true, module: true, source: true },
    });
    const known = new Map(existing.map((resource) => [resource.key, resource]));
    const takenNames = new Set(existing.map((resource) => resource.name));
    const missing = declared.filter((key) => !known.has(key));
    if (missing.length > 0) {
      await this.repository.insert(
        missing.map((key) => ({
          key,
          name: takenNames.has(permissionName(key)) ? key : permissionName(key),
          desc: AUTO_REGISTERED_DESC,
          module: moduleOf(key),
          source: 'code' as const,
        })),
      );
    }
    const stale = existing.filter(
      (resource) =>
        resource.source === 'code' && !declared.includes(resource.key),
    );
    if (declared.length > 0) {
      await this.repository.update({ key: In(declared) }, { source: 'code' });
      const ungrouped = declared.filter(
        (key) =>
          (known.get(key)?.module ?? null) === null && moduleOf(key) !== null,
      );
      for (const key of ungrouped) {
        await this.repository.update({ key }, { module: moduleOf(key) });
      }
    }
    if (stale.length > 0) {
      await this.repository.update(
        { key: In(stale.map((resource) => resource.key)) },
        { source: 'manual' },
      );
    }
    return {
      declared: declared.length,
      added: missing.length,
      stale: stale.length,
    };
  }

  catalogue() {
    return this.repository.find({ order: { key: 'ASC' } });
  }
}
