import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import { FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'crypto';

interface ErrorPayload {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
  path: string;
  method: string;
  requestId: string;
  timestamp: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<FastifyReply>();
    const req = ctx.getRequest<FastifyRequest>();

    const requestId = (req.headers['x-request-id'] as string) ?? randomUUID();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Internal server error';
    let details: unknown = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resp = exception.getResponse();
      if (typeof resp === 'string') {
        message = resp;
      } else if (typeof resp === 'object' && resp !== null) {
        const r = resp as Record<string, unknown>;
        message = (r.message as string) ?? exception.message;
        code = (r.code as string) ?? HttpStatus[status] ?? 'HTTP_ERROR';
        details = r.details ?? r.errors;
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    const payload: ErrorPayload = {
      statusCode: status,
      code,
      message,
      details,
      path: req.url,
      method: req.method,
      requestId,
      timestamp: new Date().toISOString(),
    };

    if (status >= 500) {
      this.logger.error({ err: exception, requestId, path: req.url }, 'unhandled error');
    } else {
      this.logger.warn({ requestId, path: req.url, status, message }, 'request error');
    }

    void res
      .status(status)
      .header('x-request-id', requestId)
      .send({ success: false, error: payload });
  }
}
