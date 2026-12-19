import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { map } from 'rxjs/operators';
import { Observable } from 'rxjs';

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  private readonly logger = new Logger('TransformInterceptor');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest<Request>();
    const start = Date.now();
    this.logger.log(`[req] ${request.method} ${request.url}`);
    return next.handle().pipe(
      map((data) => {
        this.logger.log(`[res] ${request.method} ${request.url} ${Date.now() - start}ms`);
        return {
          data,
          code: 200,
          message: '请求成功'
        };
      }),
    );
  }
}
