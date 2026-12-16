// Pool giả dùng chung cho test cache đọc Solutions (CR-063): đếm số lần đọc mỗi bảng và giữ dữ liệu
// trong bộ nhớ để PATCH/sync/thẻ ghi thật vào đó, GET kế tiếp đọc lại thấy thay đổi.
import { buildApp, type BuildAppOptions } from '../app.ts';
import { createMockPool, emptyResult, rowsResult, solutionsTableHandler, type MockHandler, type MockResult, type QueryCall } from './mock-pool.ts';
import type { createFakeTagTable } from './tag-table-fake.ts';
import { LIST_INDEX_SQL, PAGE_ROWS_SQL, TAG_LABELS_SQL } from '../modules/solutions/solution-columns.ts';

export const LIST_SQL = LIST_INDEX_SQL;
export const DETAIL_SQL = 'SELECT * FROM ai_solutions WHERE id = $1 LIMIT 1';
// Định danh SQL của snapshot (CR-063 đếm theo chuỗi này); task-04 đổi chuỗi sang TAG_LABELS_SQL mới.
export const TAG_DEFINITIONS_SQL = TAG_LABELS_SQL;

export type Row = Record<string, unknown>;
export type TagTable = ReturnType<typeof createFakeTagTable>;

export interface ReadCounts {
  list: number;
  detail: number;
  tags: number;
}

export interface CacheDbOptions {
  tags?: TagTable;
  /** Trễ mô phỏng cho lần đọc danh sách, để các request đồng thời thật sự chờ chung một lượt. */
  listDelayMs?: number;
  /** Xử lý trước (sync, ghi khác) — trả kết quả thì bỏ qua handler mặc định. */
  extra?: (sql: string, params: unknown[]) => MockResult | undefined;
}

export function solutionRow(overrides: Row = {}): Row {
  return {
    id: 'a', title: 'Mẫu', domain: 'tourism', tech_type: 'software', status: 'new',
    status_updated_at: null, status_updated_by: null, status_version: 1, added_date: '2026-01-01',
    deploy_year: '2025', location: 'HCMC', summary: 'Tóm tắt', hardware: null, software: 'AI',
    reason: 'Lý do', impact: 'Hiệu quả', metrics_json: [], sources_json: [], operation_details: 'Bước 1',
    images_json: [], videos_json: [], tags_json: ['AI'], scale_tier: 'small',
    sheet_updated_at: '2026-01-01T00:00:00Z', feasibility: 'pending', internal_note: null,
    is_shortlisted: false, is_liked: false, is_read: false, custom_tags: [], evaluated_at: null, synced_at: null,
    notified_at: null, is_archived: false, ...overrides,
  };
}

function applyEvaluation(solutions: Row[], params: unknown[]) {
  const [id, feasibility, internalNote, isShortlisted, , isLiked, isRead] = params;
  const row = solutions.find((item) => item.id === id);
  if (!row) return rowsResult([]);
  Object.assign(row, {
    feasibility, internal_note: internalNote, is_shortlisted: isShortlisted, is_liked: isLiked, is_read: isRead,
  });
  return rowsResult([row]);
}

/** Pool giả có trạng thái: `solutions` là bảng ai_solutions thật trong bộ nhớ (không copy). */
export function createCacheDb(solutions: Row[], options: CacheDbOptions = {}) {
  const reads: ReadCounts = { list: 0, detail: 0, tags: 0 };
  const handler: MockHandler = async (sql, params) => {
    const extra = options.extra?.(sql, params);
    if (extra) return extra;
    if (sql === TAG_DEFINITIONS_SQL) {
      reads.tags += 1;
      return rowsResult((options.tags?.rows ?? []).map((tag) => ({ ...tag })));
    }
    if (sql === LIST_SQL) {
      reads.list += 1;
      if (options.listDelayMs) await new Promise((done) => setTimeout(done, options.listDelayMs));
      return solutionsTableHandler(solutions)(sql, params);
    }
    if (sql === PAGE_ROWS_SQL) return solutionsTableHandler(solutions)(sql, params);
    if (sql === DETAIL_SQL) {
      reads.detail += 1;
      return rowsResult(solutions.filter((row) => row.id === params[0]).slice(0, 1));
    }
    if (sql.startsWith('SELECT * FROM ai_solutions WHERE id = $1 FOR UPDATE')) {
      return rowsResult(solutions.filter((row) => row.id === params[0]).slice(0, 1));
    }
    if (sql.includes('SET feasibility')) return applyEvaluation(solutions, params);
    const tagResult = options.tags?.handle(sql, params);
    return tagResult ?? emptyResult();
  };
  const { pool, calls } = createMockPool(handler);
  return { pool, calls: calls as QueryCall[], reads, solutions };
}

export async function startApp(db: ReturnType<typeof createCacheDb>, options: BuildAppOptions = {}) {
  return buildApp({ pool: db.pool, ...options });
}
