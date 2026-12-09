import { z } from 'zod';
import { makeSuccessEnvelope } from './envelope.ts';

/**
 * Contract lịch đồng bộ pg_cron (CR-028): `GET/POST /api/sync/schedule` — công khai, không token.
 * Schema ở đây chỉ chốt hình dáng wire; validate nghiệp vụ (1–3 mốc, cùng phút, không trùng,
 * sắp tăng) nằm ở `@aih/core` (`buildCronExpression`) để lỗi 400 có thông điệp tiếng Việt.
 */

/** Body `POST /api/sync/schedule`: mốc giờ dạng `HH:mm` (validate chi tiết ở core). */
export const SyncScheduleRequestSchema = z.object({
  times: z.array(z.string()),
});
export type SyncScheduleRequest = z.infer<typeof SyncScheduleRequestSchema>;

/** Lịch đọc từ `cron.job` (GET) hoặc sau khi áp thành công (POST). */
export const SyncScheduleSchema = z.object({
  /** Giờ Việt Nam tăng dần; rỗng khi chưa đọc được/lịch lạ. */
  times: z.array(z.string()),
  /** Biểu thức cron nguyên văn từ DB; giữ nguyên kể cả dạng lạ; `null` khi chưa có job. */
  cron: z.string().nullable(),
  jobExists: z.boolean(),
  readable: z.boolean(),
  /** `false` khi thiếu job, thiếu schema cron hoặc lịch không parse được → UI disable Lưu. */
  editable: z.boolean(),
});
export type SyncScheduleDTO = z.infer<typeof SyncScheduleSchema>;

/** Response `GET/POST /api/sync/schedule`: `{ data: SyncSchedule }`. */
export const SyncScheduleResponseSchema = makeSuccessEnvelope(SyncScheduleSchema);
export type SyncScheduleResponse = z.infer<typeof SyncScheduleResponseSchema>;
