import { Injectable, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from 'src/common/decorators/public.decorator';
import { PERMISSIONS_KEY } from 'src/common/decorators/permissions.decorator';
import { IS_AUTHENTICATED_ONLY_KEY } from 'src/common/decorators/authenticated-only.decorator';
import { IS_DATA_SCOPED_KEY } from 'src/common/decorators/data-scoped.decorator';
import { IS_HIGH_RISK_KEY } from 'src/common/decorators/high-risk.decorator';
import { MASKS_SENSITIVE_FIELDS_KEY } from 'src/common/decorators/mask-sensitive-fields.decorator';

export type RouteDeclaration =
  'public' | 'permission' | 'authenticated-only' | 'undeclared';

export interface RouteEntry {
  method: string;
  path: string;
  controller: string;
  handler: string;
  declaration: RouteDeclaration;
  permissions: string[];
  dataScoped: boolean;
  highRisk: boolean;
  masksSensitiveFields: boolean;
}

const methodName = (method: number | string): string =>
  typeof method === 'number'
    ? RequestMethod[method]
    : String(method).toUpperCase();

const join = (...parts: string[]) => {
  const segments = parts
    .flatMap((part) => part.split('/'))
    .filter((segment) => segment.length > 0);
  return segments.length > 0 ? `/${segments.join('/')}` : '/';
};

@Injectable()
export class RouteInventoryService {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly reflector: Reflector,
  ) {}

  list(prefix = ''): RouteEntry[] {
    const entries: RouteEntry[] = [];
    for (const wrapper of this.discovery.getControllers()) {
      const metatype = wrapper.metatype as new (...args: unknown[]) => unknown;
      if (!metatype) {
        continue;
      }
      const instance = wrapper.instance as Record<string, unknown>;
      const controller = wrapper.name ?? metatype.name;
      const classPath =
        this.reflector.get<string>(PATH_METADATA, metatype) ?? '';
      const classPermissions =
        this.reflector.get<string[]>(PERMISSIONS_KEY, metatype) ?? [];
      const classPublic =
        this.reflector.get<boolean>(IS_PUBLIC_KEY, metatype) === true;
      const classAuthenticatedOnly =
        this.reflector.get<boolean>(IS_AUTHENTICATED_ONLY_KEY, metatype) ===
        true;
      for (const handlerName of Object.getOwnPropertyNames(
        metatype.prototype,
      )) {
        if (handlerName === 'constructor') {
          continue;
        }
        const handler = (instance as any)?.[handlerName];
        if (typeof handler !== 'function') {
          continue;
        }
        const method = this.reflector.get<number | undefined>(
          METHOD_METADATA,
          handler,
        );
        if (method === undefined) {
          continue;
        }
        const path = this.reflector.get<string>(PATH_METADATA, handler) ?? '';
        const permissions =
          this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
            handler,
            metatype,
          ]) ??
          classPermissions ??
          [];
        const isPublic =
          this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
            handler,
            metatype,
          ]) === true || classPublic;
        const authenticatedOnly =
          this.reflector.getAllAndOverride<boolean>(IS_AUTHENTICATED_ONLY_KEY, [
            handler,
            metatype,
          ]) === true || classAuthenticatedOnly;
        entries.push({
          method: methodName(method),
          path: join(prefix, classPath, path),
          controller,
          handler: handlerName,
          declaration: isPublic
            ? 'public'
            : permissions.length > 0
              ? 'permission'
              : authenticatedOnly
                ? 'authenticated-only'
                : 'undeclared',
          permissions,
          dataScoped:
            this.reflector.getAllAndOverride<boolean>(IS_DATA_SCOPED_KEY, [
              handler,
              metatype,
            ]) === true,
          highRisk:
            this.reflector.getAllAndOverride<boolean>(IS_HIGH_RISK_KEY, [
              handler,
              metatype,
            ]) === true,
          masksSensitiveFields:
            this.reflector.getAllAndOverride<boolean>(
              MASKS_SENSITIVE_FIELDS_KEY,
              [handler, metatype],
            ) === true,
        });
      }
    }
    return entries.sort(
      (a, b) =>
        a.path.localeCompare(b.path) || a.method.localeCompare(b.method),
    );
  }

  declaredPermissions(): string[] {
    return [
      ...new Set(this.list().flatMap((entry) => entry.permissions)),
    ].sort();
  }
}
