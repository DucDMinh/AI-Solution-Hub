import type { Pool } from 'pg';
import { STALE_AFTER_MINUTES, STALE_MESSAGE } from './sync-shared.ts';

export { STALE_AFTER_MINUTES, STALE_MESSAGE };

interface SyncLogRow {
  id: number;
  trigger_type: string;
  started_at: Date | string;
  finished_at: Date | string | null;
  status: 'running' | 'success' | 'failed';
  total_rows: number;
  new_added: number;
  updated_rows: number;
  restored_rows: number;
  error_message: string | null;
}

interface NewsResultRow {
  sync_id: number;
  status: 'success' | 'failed';
  total_rows: number;
  imported_rows: number;
  error_message: string | null;
}

const UNDEFINED_TABLE = '42P01';

function iso(value: Date | string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

function serializeNews(row: NewsResultRow | undefined) {
  if (!row) return null;
  return { status: row.status, totalRows: row.total_rows, importedRows: row.imported_rows, errorMessage: row.error_message };
}

/**
 * Query riêng (không JOIN vào sync_logs) để code chạy trước migration 0005 vẫn đọc được nhật ký Solutions:
 * bảng chưa có (42P01) coi như chưa có kết quả Tin tức. Không có log thì không cần hỏi.
 */
async function readNewsResults(pool: Pool, syncIds: number[]): Promise<Map<number, NewsResultRow>> {
  if (syncIds.length === 0) return new Map();
  try {
    const result = await pool.query<NewsResultRow>(
      'SELECT sync_id, status, total_rows, imported_rows, error_message FROM news_sync_results WHERE sync_id = ANY($1)',
      [syncIds],
    );
    return new Map(result.rows.map((row) => [row.sync_id, row]));
  } catch (error) {
    if ((error as { code?: string }).code === UNDEFINED_TABLE) return new Map();
    throw error;
  }
}

function serializeLog(row: SyncLogRow, news: NewsResultRow | undefined) {
  // Tiến trình chết giữa chừng để lại `running`; quá hạn thì hiển thị là thất bại.
  const stale = row.status === 'running' && Date.now() - new Date(row.started_at).getTime() > STALE_AFTER_MINUTES * 60_000;
  return {
    id: row.id,
    triggerType: row.trigger_type,
    startedAt: iso(row.started_at),
    finishedAt: iso(row.finished_at),
    status: stale ? ('failed' as const) : row.status,
    totalRows: row.total_rows,
    newAdded: row.new_added,
    updatedRows: row.updated_rows,
    restoredRows: row.restored_rows,
    errorMessage: stale ? STALE_MESSAGE : row.error_message,
    news: serializeNews(news),
  };
}

export async function readSyncStatus(pool: Pool) {
  const result = await pool.query<SyncLogRow>('SELECT * FROM sync_logs ORDER BY started_at DESC, id DESC LIMIT 10');
  const newsResults = await readNewsResults(pool, result.rows.map((row) => row.id));
  const logs = result.rows.map((row) => serializeLog(row, newsResults.get(row.id)));
  const latest = logs[0];
  return {
    status: latest?.status ?? ('idle' as const),
    lastSyncAt: logs.find((log) => log.finishedAt)?.finishedAt ?? null,
    newAdded: latest?.newAdded ?? 0,
    logs,
  };
}
