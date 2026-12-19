import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuditService } from './audit.service';

const MUTATING_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private auditService: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    if (!MUTATING_METHODS.includes(request.method)) {
      return next.handle();
    }

    return next.handle().pipe(
      tap({
        next: () => {
          this.auditService.record({
            userId: request.user?.id ?? null,
            method: request.method,
            path: request.url,
            ip: request.ip,
            userAgent: request.headers?.['user-agent']
          });
        }
      })
    );
  }
}
