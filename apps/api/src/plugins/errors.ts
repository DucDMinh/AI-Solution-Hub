import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'SOLUTION_NOT_FOUND'
  | 'ORIGIN_DENIED'
  | 'READY_CHECK_FAILED'
  | 'INTERNAL_ERROR'
  | 'CONFLICT'
  | 'NOTE_REQUIRED'
  | 'RATE_LIMITED'
  | 'SYNC_RUNNING'
  | 'SYNC_NOT_CONFIGURED';

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details?: unknown;

  constructor(statusCode: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function ok<T>(data: T): { data: T } {
  return { data };
}

export function fail(
  code: ErrorCode,
  message: string,
  details?: unknown,
): { error: { code: ErrorCode; message: string; details?: unknown } } {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

export function unauthenticated(): ApiError {
  return new ApiError(401, 'UNAUTHENTICATED', 'Chưa đăng nhập hoặc session không hợp lệ.');
}

export function registerErrors(app: FastifyInstance): void {
  app.setNotFoundHandler((_request: FastifyRequest, reply: FastifyReply) => {
    void reply.status(404).send(fail('NOT_FOUND', 'Không tìm thấy route.'));
  });

  app.setErrorHandler((error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
    const apiError = error as FastifyError & Partial<ApiError>;
    if (error instanceof ApiError || (error.name === 'ApiError' && typeof apiError.statusCode === 'number' && typeof apiError.code === 'string')) {
      const statusCode = apiError.statusCode ?? error.statusCode ?? 500;
      // FastifyError.code là string tự do; chỉ ApiError (đã kiểm tra ở trên) mới có ErrorCode tin cậy.
      const code: ErrorCode = apiError.code ?? 'INTERNAL_ERROR';
      void reply.status(statusCode).send(fail(code, error.message, apiError.details));
      return;
    }
    if (error instanceof ZodError) {
      void reply.status(400).send(fail('VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', error.issues));
      return;
    }
    if (error.validation) {
      void reply.status(400).send(fail('VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', error.validation));
      return;
    }
    if (typeof error.statusCode === 'number' && error.statusCode >= 400 && error.statusCode < 500) {
      void reply
        .status(error.statusCode)
        .send(fail('VALIDATION_ERROR', error.message || 'Dữ liệu không hợp lệ.'));
      return;
    }
    request.log.error({ err: error }, 'request failed');
    void reply.status(500).send(fail('INTERNAL_ERROR', 'Lỗi hệ thống, vui lòng thử lại.'));
  });
}
