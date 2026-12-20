import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from 'src/redis/redis.module';
import { AUTH_POLICY, type AuthPolicy } from '../auth-policy';

export interface ResolvedPermissions {
  super: boolean;
  permissions: string[];
}

export const SUPER_ADMIN = '*';

const VERSION_KEY = 'iam:perms:version';

@Injectable()
export class PermissionCacheService {
  constructor(
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async resolve(
    userId: string,
    loader: () => Promise<ResolvedPermissions>,
  ): Promise<ResolvedPermissions> {
    const version = (await this.redis.get(VERSION_KEY)) ?? '0';
    const key = `iam:perms:${version}:${userId}`;
    const cached = await this.redis.get(key);
    if (cached) {
      return JSON.parse(cached) as ResolvedPermissions;
    }
    const resolved = await loader();
    await this.redis.set(
      key,
      JSON.stringify(resolved),
      'EX',
      this.policy.permissionCacheSeconds,
    );
    return resolved;
  }

  async invalidateUser(userId: string): Promise<void> {
    const version = (await this.redis.get(VERSION_KEY)) ?? '0';
    await this.redis.del(`iam:perms:${version}:${userId}`);
  }

  async invalidateAll(): Promise<void> {
    await this.redis.incr(VERSION_KEY);
  }

  allows(resolved: ResolvedPermissions, permission: string): boolean {
    return resolved.super || resolved.permissions.includes(permission);
  }
}
