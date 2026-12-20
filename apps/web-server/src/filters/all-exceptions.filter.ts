import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { Request, Response } from 'express';

const REASON_PHRASES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'Bad Request',
  [HttpStatus.UNAUTHORIZED]: 'Unauthorized',
  [HttpStatus.FORBIDDEN]: 'Forbidden',
  [HttpStatus.NOT_FOUND]: 'Not Found',
  [HttpStatus.CONFLICT]: 'Conflict',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'Unprocessable Entity',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Too Many Requests',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'Internal Server Error'
};

const DUPLICATE_ENTRY_CODES = ['ER_DUP_ENTRY', '23505', 'SQLITE_CONSTRAINT_UNIQUE'];

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private logger = new Logger('AllExceptionsFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = status;
    let error = REASON_PHRASES[status];
    let message = 'Internal Server Error';
    let details: unknown = undefined;
    let retryAfterSeconds: number | undefined = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      const bodyCode = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).code : undefined;
      code = typeof bodyCode === 'number' ? bodyCode : status;
      error = REASON_PHRASES[status] || `HTTP ${status}`;
      message = exception.message;
      details = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).details : undefined;
      const rawRetryAfter = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).retryAfterSeconds : undefined;
      retryAfterSeconds = typeof rawRetryAfter === 'number' && rawRetryAfter > 0 ? Math.ceil(rawRetryAfter) : undefined;
    } else if (exception instanceof QueryFailedError && DUPLICATE_ENTRY_CODES.includes(String((exception as any).code))) {
      status = HttpStatus.CONFLICT;
      code = status;
      error = REASON_PHRASES[status];
      message = '数据已存在';
    } else {
      this.logger.error((exception as Error)?.message, (exception as Error)?.stack);
    }

    if (retryAfterSeconds !== undefined) {
      response.setHeader('Retry-After', String(retryAfterSeconds));
    }
    response.status(status).json({
      code,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      timestamp: new Date().toISOString(),
      path: request.url,
      error,
      details,
      message
    });
  }
}
