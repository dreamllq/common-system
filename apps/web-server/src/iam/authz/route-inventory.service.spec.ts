import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Controller, Get, Post } from '@nestjs/common';
import { Public } from 'src/common/decorators/public.decorator';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { AuthenticatedOnly } from 'src/common/decorators/authenticated-only.decorator';
import { RouteInventoryService } from './route-inventory.service';

@Controller('things')
class ManagedController {
  @Get()
  list() {}

  @Post()
  @RequirePermissions('things_write')
  create() {}

  @Public()
  @Get('public')
  open() {}
}

@Controller('self')
@AuthenticatedOnly()
class SelfServiceController {
  @Get('me')
  me() {}
}

@Controller('legacy')
class UndeclaredController {
  @Get()
  list() {}

  @Post()
  @RequirePermissions('legacy_write', 'legacy_audit')
  change() {}
}

describe('RouteInventoryService', () => {
  let inventory: RouteInventoryService;

  const route = (method: string, path: string) =>
    inventory
      .list('/api')
      .find((entry) => entry.method === method && entry.path === path);

  beforeEach(async () => {
    const controllers = [
      ManagedController,
      SelfServiceController,
      UndeclaredController,
    ].map((metatype) => ({
      metatype,
      instance: new metatype(),
      name: metatype.name,
    }));
    const { Reflector } = await import('@nestjs/core');
    const reflector = new Reflector();
    inventory = new RouteInventoryService(
      { getControllers: () => controllers } as any,
      reflector,
    );
    void vi;
  });

  it('classifies every route by its declaration', () => {
    expect(
      inventory
        .list('/api')
        .map((entry) => [entry.method, entry.path, entry.declaration]),
    ).toEqual([
      ['GET', '/api/legacy', 'undeclared'],
      ['POST', '/api/legacy', 'permission'],
      ['GET', '/api/self/me', 'authenticated-only'],
      ['GET', '/api/things', 'undeclared'],
      ['POST', '/api/things', 'permission'],
      ['GET', '/api/things/public', 'public'],
    ]);
  });

  it('lists the permissions a route requires', () => {
    expect(route('POST', '/api/legacy')).toMatchObject({
      permissions: ['legacy_write', 'legacy_audit'],
      controller: 'UndeclaredController',
      handler: 'change',
    });
    expect(route('GET', '/api/legacy')).toMatchObject({ permissions: [] });
  });

  it('collects the distinct permission keys declared anywhere', () => {
    expect(inventory.declaredPermissions()).toEqual([
      'legacy_audit',
      'legacy_write',
      'things_write',
    ]);
  });
});
