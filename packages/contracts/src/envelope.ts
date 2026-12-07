import { z } from 'zod';

/**
 * Common contract envelope (API_SPEC §3).
 *
 * Success: { data: {} }
 * Error:   { error: { code, message, details? } }
 *
 * `details` optional; không chứa secret, stack trace hoặc connection string.
 */

export const ErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
});
export type ErrorDTO = z.infer<typeof ErrorSchema>;

export const ErrorEnvelopeSchema = z.object({ error: ErrorSchema });
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

/**
 * Tạo schema envelope success cho dữ liệu kiểu T: { data: <T> }.
 * Dùng zod schema của T làm schema cho trường `data`.
 */
export function makeSuccessEnvelope<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({ data: dataSchema });
}
export type SuccessEnvelope<T> = { data: T };

export type ApiEnvelope<T> = SuccessEnvelope<T> | ErrorEnvelope;

/**
 * Pagination query (API_SPEC §3.3): page ≥ 1, pageSize 1–100.
 * Query param từ URL là string → dùng z.coerce để ép kiểu.
 * Mặc định page = 1, pageSize = 20.
 */
export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

/**
 * Pagination response body.
 */
export const PaginationResponseSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(100),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type PaginationResponse = z.infer<typeof PaginationResponseSchema>;

/**
 * Envelope phân trang: { data: T[], pagination: {...} }.
 */
export function makePaginatedEnvelope<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    data: z.array(itemSchema),
    pagination: PaginationResponseSchema,
  });
}
export type PaginatedEnvelope<T> = {
  data: T[];
  pagination: PaginationResponse;
};
