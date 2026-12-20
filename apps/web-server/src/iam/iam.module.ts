import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from 'src/redis/redis.module';
import { AUTH_POLICY, loadAuthPolicy } from './auth-policy';
import { IamAuditEvent } from './audit/iam-audit-event.entity';
import { SecurityAuditService } from './audit/security-audit.service';
import { jwtConstants } from './jwt.constants';
import { IamSession } from './session/iam-session.entity';
import { AuthSessionService } from './session/auth-session.service';
import { SessionStore } from './session/session.store';

@Module({
  imports: [JwtModule.register({ secret: jwtConstants.secret }), RedisModule, TypeOrmModule.forFeature([IamSession, IamAuditEvent])],
  providers: [
    { provide: AUTH_POLICY, useFactory: () => loadAuthPolicy() },
    SessionStore,
    AuthSessionService,
    SecurityAuditService
  ],
  exports: [JwtModule, AUTH_POLICY, SessionStore, AuthSessionService, SecurityAuditService]
})
export class IamModule {}
