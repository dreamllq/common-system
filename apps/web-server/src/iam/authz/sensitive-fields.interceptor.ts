import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, type Observable } from 'rxjs';
import { MASKS_SENSITIVE_FIELDS_KEY } from 'src/common/decorators/mask-sensitive-fields.decorator';
import type { AuthenticatedRequest } from '../guards/request-guards';
import { decide } from './abac/decide';
import { GrantLoaderService } from './abac/grant-loader.service';
import { PermissionCacheService } from './permission-cache.service';
import { maskSensitiveFields, SENSITIVE_FIELDS } from './sensitive-fields';

@Injectable()
export class SensitiveFieldsInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly grants: GrantLoaderService,
    private readonly cache: PermissionCacheService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const targets = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean>(
        MASKS_SENSITIVE_FIELDS_KEY,
        targets,
      ) !== true
    ) {
      return next.handle();
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    return next.handle().pipe(
      map(async (body) => {
        const userId = request.user?.id;
        if (!userId || !body || typeof body !== 'object') {
          return body;
        }
        const resolved = await this.cache.resolve(userId, () =>
          this.grants.load(userId),
        );
        if (resolved.super) {
          return body;
        }
        const contextNow = {
          now: new Date(),
          ip: request.ip ?? null,
          system: request.user?.system ?? 'console',
          timeZone: 'Asia/Shanghai',
        };
        const allowed = (permission: string) =>
          decide(resolved, [permission], contextNow).allowed;
        const required = SENSITIVE_FIELDS.filter(
          (entry) => !allowed(entry.permission),
        ).map((entry) => entry.permission);
        if (required.length === 0) {
          return body;
        }
        maskSensitiveFields(
          body,
          (permission) => !required.includes(permission),
          userId,
        );
        return body;
      }),
    );
  }
}
