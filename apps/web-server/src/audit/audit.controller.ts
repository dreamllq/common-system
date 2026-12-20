import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { RequirePermissions } from 'src/common/decorators/permissions.decorator';
import { SuccessResult } from 'src/common-model';
import { TransformInterceptor } from 'src/interceptors/transform.interceptor';
import { IamAuditEvent } from 'src/iam/audit/iam-audit-event.entity';
import { AuditLog } from './audit-log.entity';
import { AuditRequestQueryDto, AuditSecurityQueryDto } from './audit-query.dto';
import { AuditQueryService } from './audit-query.service';

class AuditSecurityList {
  @ApiProperty({ type: IamAuditEvent, isArray: true })
    list: IamAuditEvent[];

  @ApiProperty()
    count: number;
}

export class AuditSecurityPaginateResponse extends SuccessResult<AuditSecurityList> {
  @ApiProperty({ type: AuditSecurityList })
    data: AuditSecurityList;
}

class AuditRequestList {
  @ApiProperty({ type: AuditLog, isArray: true })
    list: AuditLog[];

  @ApiProperty()
    count: number;
}

export class AuditRequestPaginateResponse extends SuccessResult<AuditRequestList> {
  @ApiProperty({ type: AuditRequestList })
    data: AuditRequestList;
}

class AuditAction {
  @ApiProperty()
    action: string;

  @ApiProperty()
    label: string;
}

export class AuditActionCatalogResponse extends SuccessResult<AuditAction[]> {
  @ApiProperty({ type: AuditAction, isArray: true })
    data: AuditAction[];
}

@ApiTags('audit')
@UseInterceptors(new TransformInterceptor())
@Controller('audit')
export class AuditController {
  constructor(private readonly auditQueryService: AuditQueryService) {}

  @ApiOperation({
    summary: '安全审计事件（登录、令牌、会话、拒绝访问）',
    operationId: 'securityEvents'
  })
  @ApiOkResponse({ type: AuditSecurityPaginateResponse })
  @RequirePermissions('audit_read')
  @Get('security')
  async securityEvents(@Query() query: AuditSecurityQueryDto) {
    const [list, count] = await this.auditQueryService.securityEvents(query);
    return { list, count };
  }

  @ApiOperation({
    summary: '安全审计事件类型目录',
    operationId: 'securityActionCatalog'
  })
  @ApiOkResponse({ type: AuditActionCatalogResponse })
  @RequirePermissions('audit_read')
  @Get('security/catalog')
  securityActionCatalog() {
    return this.auditQueryService.actionCatalog();
  }

  @ApiOperation({
    summary: '写操作审计（请求日志）',
    operationId: 'requestLogs'
  })
  @ApiOkResponse({ type: AuditRequestPaginateResponse })
  @RequirePermissions('audit_read')
  @Get('requests')
  async requestLogs(@Query() query: AuditRequestQueryDto) {
    const [list, count] = await this.auditQueryService.requests(query);
    return { list, count };
  }
}
