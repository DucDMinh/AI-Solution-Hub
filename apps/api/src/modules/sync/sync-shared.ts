import type { Pool, PoolClient } from 'pg';

// Phần dùng chung của đồng bộ Solutions (service.ts) và Tin tức (news-sync.ts), tách riêng để hai
// bên không import vòng lẫn nhau.

export const STALE_AFTER_MINUTES = 5;
export const STALE_MESSAGE = `Quá ${STALE_AFTER_MINUTES} phút không hoàn tất.`;
export const MAX_REPORTED_ROW_ERRORS = 20;
// R-14: chặn ghi cả đợt khi tỷ lệ dòng lỗi vượt 30% (fail-closed, đúng 30% vẫn chạy).
export const MAX_INVALID_ROW_RATIO = 0.3;

/** Giữ lookup và ghi Solutions cùng lượt với các thao tác sửa danh mục thẻ. */
export async function lockSolutionTags(client: PoolClient): Promise<void> {
  await client.query('SELECT pg_advisory_xact_lock($1)', [815_141_521]);
}

export async function inTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export interface LabelledRowError {
  /** Tên nhóm hiển thị trước "dòng N" (Tin tức có hai tab); Solutions để trống. */
  label?: string;
  row: number;
  reason: string;
}

/** `N dòng lỗi. <label> dòng 5: lý do; ...` — tối đa `MAX_REPORTED_ROW_ERRORS` dòng, phần còn lại gộp thành "và N dòng khác". */
export function summarizeRowErrors(errors: LabelledRowError[]): string | null {
  if (errors.length === 0) return null;
  const shown = errors
    .slice(0, MAX_REPORTED_ROW_ERRORS)
    .map((error) => `${error.label ? `${error.label} ` : ''}dòng ${error.row}: ${error.reason}`);
  const hidden = errors.length - shown.length;
  return `${errors.length} dòng lỗi. ${shown.join('; ')}${hidden > 0 ? `; và ${hidden} dòng khác` : ''}`;
}

/** Ngưỡng R-14 dạng câu chữ, dùng chung để hai nguồn báo cùng một kiểu. */
export function invalidRatioMessage(invalidRatio: number): string {
  const percent = Math.round(invalidRatio * 100);
  return `Tỷ lệ dòng lỗi ${percent}% vượt ngưỡng ${Math.round(MAX_INVALID_ROW_RATIO * 100)}%`;
}
