import { z } from 'zod';
import { makeSuccessEnvelope } from './envelope.ts';

/**
 * Contract mục "Tin tức" (CR-023, R-43): `GET /api/news` và kết quả đồng bộ Tin tức.
 * Chỉ dùng ở tầng type/compile-time như `tags.ts` — API không parse runtime nên wire không đổi.
 * Nhóm khớp `NEWS_GROUPS` của `@aih/core` (contracts không phụ thuộc core).
 */

export const NewsGroupKeySchema = z.enum(['image', 'chat']);
export type NewsGroupKey = z.infer<typeof NewsGroupKeySchema>;

/**
 * Một dòng Tin tức. Giá là chuỗi nguyên văn (số canonical hoặc `N/A`) để không mất `N/A`
 * và không sai số; UI mới định dạng. `priceSecondary` luôn `null` ở nhóm ảnh.
 */
export const NewsRowSchema = z.object({
  position: z.number().int(),
  updatedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  provider: z.string(),
  model: z.string(),
  kind: z.string(),
  priceMain: z.string(),
  priceSecondary: z.string().nullable(),
  costEstimate: z.string().nullable(),
  offer: z.string(),
  note: z.string(),
  source: z.string(),
});
export type NewsRowDTO = z.infer<typeof NewsRowSchema>;

/** Response `GET /api/news`: `{ data: { groups: { image, chat }, lastSyncedAt } }`. */
export const NewsResponseSchema = makeSuccessEnvelope(
  z.object({
    groups: z.object({
      image: z.array(NewsRowSchema),
      chat: z.array(NewsRowSchema),
    }),
    lastSyncedAt: z.string().nullable(),
  }),
);
export type NewsResponse = z.infer<typeof NewsResponseSchema>;

/** Kết quả phần Tin tức của một lượt đồng bộ (sync API và web). */
export const NewsSyncResultSchema = z.object({
  status: z.enum(['success', 'failed', 'skipped']),
  totalRows: z.number().int().min(0),
  importedRows: z.number().int().min(0),
  errorMessage: z.string().nullable(),
});
export type NewsSyncResult = z.infer<typeof NewsSyncResultSchema>;
