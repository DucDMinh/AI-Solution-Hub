import type { Pool } from 'pg';
import { STALE_AFTER_MINUTES, STALE_MESSAGE } from './service.ts';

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

function iso(value: Date | string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

function serializeLog(row: SyncLogRow) {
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
  };
}

export async function readSyncStatus(pool: Pool) {
  const result = await pool.query<SyncLogRow>('SELECT * FROM sync_logs ORDER BY started_at DESC, id DESC LIMIT 10');
  const logs = result.rows.map(serializeLog);
  const latest = logs[0];
  return {
    status: latest?.status ?? ('idle' as const),
    lastSyncAt: logs.find((log) => log.finishedAt)?.finishedAt ?? null,
    newAdded: latest?.newAdded ?? 0,
    logs,
  };
}
