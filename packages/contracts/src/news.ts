import { z } from 'zod';
import { makePaginatedEnvelope, makeSuccessEnvelope, PaginationQuerySchema } from './envelope.ts';

/**
 * Contract mục "Tin tức" (CR-023, R-43): `GET /api/news` và kết quả đồng bộ Tin tức.
 * CR-035 thêm `sourceUrl` cho dòng giá và contract Cụm tin cho `GET /api/news/clusters` (cụm, deal, `linkUrl`).
 * Chỉ dùng ở tầng type/compile-time như `tags.ts` — API không parse runtime nên wire không đổi.
 * Nhóm khớp `NEWS_GROUPS` của `@aih/core` (contracts không phụ thuộc core).
 */

export const NewsGroupKeySchema = z.enum(['image', 'chat']);
export type NewsGroupKey = z.infer<typeof NewsGroupKeySchema>;

/** Ngày dạng `YYYY-MM-DD`; định dạng hiển thị `DD/MM/YYYY` không hợp lệ ở contract. */
const NewsDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * Một dòng Tin tức. Giá là chuỗi nguyên văn (số canonical hoặc `N/A`) để không mất `N/A`
 * và không sai số; UI mới định dạng. `priceSecondary` luôn `null` ở nhóm ảnh.
 * `sourceUrl` tùy chọn: API cũ chưa có trường này vẫn parse được.
 */
export const NewsRowSchema = z.object({
  position: z.number().int(),
  updatedOn: NewsDateSchema,
  provider: z.string(),
  model: z.string(),
  kind: z.string(),
  priceMain: z.string(),
  priceSecondary: z.string().nullable(),
  costEstimate: z.string().nullable(),
  offer: z.string(),
  note: z.string(),
  source: z.string(),
  sourceUrl: z.string().nullable().optional(),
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

/**
 * Một deal chi tiết (CR-035, R-47). Giá và `%` là chuỗi đúng chữ hiển thị trên sheet.
 * `linkUrl` là `null` khi ô không có link `http`/`https` nào.
 */
export const NewsDealSchema = z.object({
  position: z.number().int(),
  updatedOn: NewsDateSchema,
  group: NewsGroupKeySchema,
  provider: z.string(),
  name: z.string(),
  originalPrice: z.string(),
  dealPrice: z.string(),
  saving: z.string(),
  howTo: z.string(),
  conditions: z.string(),
  linkLabel: z.string(),
  linkUrl: z.string().nullable(),
});
export type NewsDealDTO = z.infer<typeof NewsDealSchema>;

/** Một cụm tin (CR-035, R-48): tóm tắt hai nhóm, bài tổng hợp và các deal thuộc cụm. */
export const NewsClusterSchema = z.object({
  code: z.string(),
  updatedOn: NewsDateSchema,
  title: z.string(),
  imageSummary: z.string(),
  chatSummary: z.string(),
  digest: z.string(),
  deals: z.array(NewsDealSchema),
});
export type NewsClusterDTO = z.infer<typeof NewsClusterSchema>;

/**
 * Query `GET /api/news/clusters`. Mặc định 5 cụm/trang, ghi đè mặc định 20 của `PaginationQuerySchema`.
 * `page` có trần 100000: `page` quá lớn (vd `1e20`) làm OFFSET vượt bigint và thành 500 thay vì 400.
 */
export const NewsClustersQuerySchema = PaginationQuerySchema.extend({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(5),
});
export type NewsClustersQuery = z.infer<typeof NewsClustersQuerySchema>;

/**
 * Response `GET /api/news/clusters`: `{ data: NewsCluster[], pagination, lastSyncedAt }`.
 * Cùng envelope phân trang với `GET /api/solutions`, thêm `lastSyncedAt` ở cấp cao nhất.
 */
export const NewsClustersResponseSchema = makePaginatedEnvelope(NewsClusterSchema).extend({
  lastSyncedAt: z.string().datetime().nullable(),
});
export type NewsClustersResponse = z.infer<typeof NewsClustersResponseSchema>;

/** Metadata cho bộ chọn cụm tin, không tải bài tổng hợp hoặc các deal. */
export const NewsClusterOptionSchema = NewsClusterSchema.pick({ code: true, title: true, updatedOn: true });
export const NewsClusterOptionsResponseSchema = makePaginatedEnvelope(NewsClusterOptionSchema);
export type NewsClusterOptionsResponse = z.infer<typeof NewsClusterOptionsResponseSchema>;
export const NEWS_DEALS_SEARCH_MAX_LENGTH = 200;

/**
 * Query `GET /api/news/deals` (CR-036, CR-047, CR-049).
 * `position` là số dòng trên Sheet, duy nhất toàn bảng `news_deals` nên lọc theo `position`
 * xác định đúng một deal; trần 2147483647 (int4) chặn giá trị vượt cột Postgres thành 500.
 * Mã cụm, nhóm và từ khóa kết hợp AND. `group` và `position` vẫn loại trừ nhau.
 */
export const NewsDealsQuerySchema = PaginationQuerySchema.extend({
  page: NewsClustersQuerySchema.shape.page,
  clusterCode: z.string().trim().min(1).refine((code) => !code.includes('\u0000')).optional(),
  position: z.coerce.number().int().min(1).max(2147483647).optional(),
  group: NewsGroupKeySchema.optional(),
  q: z.string().trim().max(NEWS_DEALS_SEARCH_MAX_LENGTH).refine((value) => !value.includes('\u0000')).optional(),
}).refine(({ position, group }) => position === undefined || group === undefined, {
  path: ['group'],
  message: 'Chỉ lọc theo vị trí dòng hoặc nhóm.',
});
export type NewsDealsQuery = z.infer<typeof NewsDealsQuerySchema>;

export const NewsDealDetailSchema = NewsDealSchema.extend({ clusterCode: z.string() });
export type NewsDealDetailDTO = z.infer<typeof NewsDealDetailSchema>;

export const NewsDealsResponseSchema = makePaginatedEnvelope(NewsDealDetailSchema).extend({
  lastSyncedAt: z.string().datetime().nullable(),
});
export type NewsDealsResponse = z.infer<typeof NewsDealsResponseSchema>;
