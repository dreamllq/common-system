import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IamAuditEvent } from 'src/iam/audit/iam-audit-event.entity';
import { IamSession } from 'src/iam/session/iam-session.entity';
import { AuditLog } from './audit-log.entity';
import { AuditService } from './audit.service';
import { AuditController } from './audit.controller';
import { AuditQueryService } from './audit-query.service';
import { AuditRetentionService } from './audit-retention.service';

@Module({
  imports: [TypeOrmModule.forFeature([AuditLog, IamAuditEvent, IamSession])],
  controllers: [AuditController],
  providers: [AuditService, AuditQueryService, AuditRetentionService],
  exports: [AuditService, AuditQueryService]
})
export class AuditModule {}
