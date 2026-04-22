import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiResponse<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(_ctx: ExecutionContext, next: CallHandler<T>): Observable<ApiResponse<T>> {
    return next.handle().pipe(
      map((data) => {
        if (
          data &&
          typeof data === 'object' &&
          'items' in (data as object) &&
          'meta' in (data as object)
        ) {
          const payload = data as unknown as { items: unknown; meta: Record<string, unknown> };
          return { success: true, data: payload.items as T, meta: payload.meta };
        }
        return { success: true, data };
      }),
    );
  }
}
