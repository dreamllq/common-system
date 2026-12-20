import { Module } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from 'src/redis/redis.module';
import { Resource } from 'src/resources/resource.entity';
import { User } from 'src/users/user.entity';
import { AUTH_POLICY, loadAuthPolicy } from './auth-policy';
import { IamAuditEvent } from './audit/iam-audit-event.entity';
import { SecurityAuditService } from './audit/security-audit.service';
import { AuthzController } from './authz/authz.controller';
import { PermissionCacheService } from './authz/permission-cache.service';
import { IamGrantRule } from './authz/iam-grant-rule.entity';
import { GrantRuleService } from './authz/grant-rule.service';
import { GrantLoaderService } from './authz/abac/grant-loader.service';
import { AuthzExplainService } from './authz/abac/authz-explain.service';
import { DataScopeService } from './authz/data-scope.service';
import { SensitiveFieldsInterceptor } from './authz/sensitive-fields.interceptor';
import { SystemService } from './authz/system/system.service';
import { IamIdentity } from './identity/iam-identity.entity';
import { IamIdentityProvider } from './identity/iam-identity-provider.entity';
import { IDENTITY_PROVIDER_REGISTRY } from './identity/identity-provider';
import { createIdentityProviders } from './identity/providers';
import { IdentityService } from './identity/identity.service';
import { IdentityController } from './identity/identity.controller';
import { IdentityProviderController } from './identity/identity-provider.controller';
import { IamSystem } from './authz/system/iam-system.entity';
import { SystemController } from './authz/system/system.controller';
import { Role } from 'src/roles/role.entity';
import { DepartmentModule } from 'src/department/department.module';
import { PermissionRegistryService } from './authz/permission-registry.service';
import { RouteInventoryService } from './authz/route-inventory.service';
import { jwtConstants } from './jwt.constants';
import { LoginProtectionService } from './login-protection/login-protection.service';
import { IamPasswordHistory } from './password/iam-password-history.entity';
import { PasswordPolicyService } from './password/password-policy.service';
import { IamSession } from './session/iam-session.entity';
import { AuthSessionService } from './session/auth-session.service';
import { SessionStore } from './session/session.store';

@Module({
  imports: [
    JwtModule.register({ secret: jwtConstants.secret }),
    RedisModule,
    DepartmentModule,
    TypeOrmModule.forFeature([
      IamSession,
      IamAuditEvent,
      IamPasswordHistory,
      Resource,
      User,
      IamGrantRule,
      IamSystem,
      Role,
      IamIdentity,
      IamIdentityProvider,
    ]),
  ],
  controllers: [AuthzController, SystemController, IdentityController, IdentityProviderController],
  providers: [
    { provide: AUTH_POLICY, useFactory: () => loadAuthPolicy() },
    { provide: IDENTITY_PROVIDER_REGISTRY, useFactory: () => createIdentityProviders() },
    SessionStore,
    AuthSessionService,
    SecurityAuditService,
    LoginProtectionService,
    PasswordPolicyService,
    DiscoveryService,
    RouteInventoryService,
    PermissionRegistryService,
    PermissionCacheService,
    GrantRuleService,
    GrantLoaderService,
    AuthzExplainService,
    DataScopeService,
    SensitiveFieldsInterceptor,
    SystemService,
    IdentityService,
  ],
  exports: [
    JwtModule,
    AUTH_POLICY,
    SessionStore,
    AuthSessionService,
    SecurityAuditService,
    LoginProtectionService,
    PasswordPolicyService,
    PermissionCacheService,
    GrantRuleService,
    GrantLoaderService,
    DataScopeService,
    SystemService,
    IDENTITY_PROVIDER_REGISTRY,
    IdentityService,
  ],
})
export class IamModule {}
