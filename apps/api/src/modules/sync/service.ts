import type { Pool, PoolClient } from 'pg';
import { hasValidHeader, parseSheetRows, type ParsedSheet, type SheetSolution, type SheetTagDefinition } from '@aih/core';
import { ApiError } from '../../plugins/errors.ts';
import { SheetsError, type SheetsClient } from './sheets-client.ts';

const SYNC_LOCK_KEY = 815_141_520;
export const STALE_AFTER_MINUTES = 5;
const MAX_REPORTED_ROW_ERRORS = 20;
// R-14: chặn archive cả đợt khi tỷ lệ dòng lỗi vượt 30% (fail-closed, đúng 30% vẫn chạy).
const MAX_INVALID_ROW_RATIO = 0.3;
export const STALE_MESSAGE = `Quá ${STALE_AFTER_MINUTES} phút không hoàn tất.`;

export interface SyncResult {
  syncId: number;
  status: 'success' | 'failed';
  totalRows: number;
  newAdded: number;
  updatedRows: number;
  restoredRows: number;
  errorMessage: string | null;
}

type Counts = Pick<SyncResult, 'newAdded' | 'updatedRows' | 'restoredRows'>;

async function inTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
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

/**
 * Giữ chỗ bằng bản ghi `running`. Advisory lock cấp transaction (không phải cấp phiên, vì
 * transaction pooler đổi phiên) làm cho bước kiểm-và-tạo nguyên tử.
 */
async function claimRun(pool: Pool): Promise<number> {
  return inTransaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [SYNC_LOCK_KEY]);
    await client.query(
      `UPDATE sync_logs SET status = 'failed', finished_at = NOW(), error_message = $1
       WHERE status = 'running' AND started_at < NOW() - make_interval(mins => $2)`,
      [STALE_MESSAGE, STALE_AFTER_MINUTES],
    );
    const running = await client.query("SELECT id FROM sync_logs WHERE status = 'running' LIMIT 1");
    if (running.rows.length > 0) throw new ApiError(409, 'SYNC_RUNNING', 'Đang có một đợt đồng bộ khác.');
    const inserted = await client.query<{ id: number }>(
      "INSERT INTO sync_logs (trigger_type, status, started_at) VALUES ('manual', 'running', NOW()) RETURNING id",
    );
    return (inserted.rows[0] as { id: number }).id;
  });
}

// R-12: feasibility, internal_note, is_shortlisted, custom_tags, evaluated_at không có mặt ở đây.
// CR-013: 22 cột DB tương ứng 21 trường Sheet A–U (metrics tách metrics_raw/metrics_json);
// không có status_updated_at/status_updated_by — bản ghi mới nhận NULL từ DB,
// bản ghi đã có (kể cả restore) giữ nguyên vì DO UPDATE không đụng 2 cột.
const SOURCE_COLUMNS = [
  'id', 'title', 'domain', 'tech_type', 'status', 'added_date', 'deploy_year', 'location', 'summary',
  'hardware', 'software', 'reason', 'impact', 'metrics_raw', 'metrics_json', 'sources_json', 'operation_details',
  'images_json', 'videos_json', 'tags_json', 'scale_tier', 'sheet_updated_at',
];

const UPSERT_SQL = `INSERT INTO ai_solutions (${SOURCE_COLUMNS.join(', ')}, synced_at, is_archived)
VALUES (${SOURCE_COLUMNS.map((_, index) => `$${index + 1}`).join(', ')}, NOW(), FALSE)
ON CONFLICT (id) DO UPDATE SET
${SOURCE_COLUMNS.slice(1).map((column) => `${column} = EXCLUDED.${column}`).join(', ')},
synced_at = NOW(), is_archived = FALSE`;

function upsertParams(item: SheetSolution): unknown[] {
  return [
    item.id, item.title, item.domain, item.techType, item.status, item.addedDate, item.deployYear,
    item.location, item.summary, item.hardware, item.software, item.reason, item.impact,
    item.metricsRaw, JSON.stringify(item.metrics), JSON.stringify(item.sources), item.operationDetails,
    JSON.stringify(item.images), JSON.stringify(item.videos), JSON.stringify(item.tags), item.scaleTier,
    item.sheetUpdatedAt,
  ];
}

async function writeSolutions(client: PoolClient, parsed: ParsedSheet): Promise<Counts> {
  for (const domain of parsed.newDomains) {
    await client.query(
      `INSERT INTO tag_definitions (group_key, slug, display_label) VALUES ('domain', $1, $2)
       ON CONFLICT (group_key, slug) DO NOTHING`,
      [domain.slug, domain.displayLabel],
    );
  }
  const existing = await client.query<{ id: string; is_archived: boolean }>('SELECT id, is_archived FROM ai_solutions');
  const archivedById = new Map(existing.rows.map((row) => [row.id, row.is_archived]));
  const counts: Counts = { newAdded: 0, updatedRows: 0, restoredRows: 0 };
  for (const item of parsed.solutions) {
    const archived = archivedById.get(item.id);
    if (archived === undefined) counts.newAdded += 1;
    else if (archived) counts.restoredRows += 1;
    else counts.updatedRows += 1;
    await client.query(UPSERT_SQL, upsertParams(item));
  }
  await client.query(
    'UPDATE ai_solutions SET is_archived = TRUE, synced_at = NOW() WHERE is_archived = FALSE AND NOT (id = ANY($1::text[]))',
    [parsed.solutions.map((item) => item.id)],
  );
  return counts;
}

function rowErrorSummary(parsed: ParsedSheet): string | null {
  if (parsed.rowErrors.length === 0) return null;
  const shown = parsed.rowErrors.slice(0, MAX_REPORTED_ROW_ERRORS).map((error) => `dòng ${error.row}: ${error.reason}`);
  const hidden = parsed.rowErrors.length - shown.length;
  return `${parsed.rowErrors.length} dòng lỗi. ${shown.join('; ')}${hidden > 0 ? `; và ${hidden} dòng khác` : ''}`;
}

async function finishRun(client: Pool | PoolClient, result: SyncResult): Promise<void> {
  await client.query(
    `UPDATE sync_logs SET status = $2, finished_at = NOW(), total_rows = $3, new_added = $4,
       updated_rows = $5, restored_rows = $6, error_message = $7 WHERE id = $1`,
    [result.syncId, result.status, result.totalRows, result.newAdded, result.updatedRows, result.restoredRows, result.errorMessage],
  );
}

/** Fetch, parse và ghi toàn bộ trong một transaction. Ném lỗi trước khi ghi nếu dữ liệu nguồn không tin được. */
async function applySheet(pool: Pool, client: SheetsClient, syncId: number, seen: { totalRows: number }): Promise<SyncResult> {
  const [header, ...rows] = await client.readRows();
  if (!hasValidHeader(header)) throw new SheetsError('Dòng header của tab Solutions không đúng 21 cột A–U.');

  return inTransaction(pool, async (tx) => {
    // Khóa dòng log: nếu đợt này đã bị coi là quá hạn thì không được ghi đè dữ liệu của đợt sau.
    const own = await tx.query<{ status: string }>('SELECT status FROM sync_logs WHERE id = $1 FOR UPDATE', [syncId]);
    if (own.rows[0]?.status !== 'running') throw new SheetsError(STALE_MESSAGE);
    const definitions = await tx.query<SheetTagDefinition>(
      'SELECT group_key, slug, display_label, aliases FROM tag_definitions ORDER BY sort_order, id',
    );
    const parsed = parseSheetRows(rows, definitions.rows);
    seen.totalRows = parsed.totalRows;
    if (parsed.solutions.length === 0) {
      // Không archive gì khi Sheet không còn dòng hợp lệ nào (nhiều khả năng là lỗi nguồn).
      throw new SheetsError(['Không có dòng hợp lệ nào, giữ nguyên dữ liệu.', rowErrorSummary(parsed)].filter(Boolean).join(' '));
    }
    const invalidRatio = parsed.rowErrors.length / parsed.totalRows;
    if (invalidRatio > MAX_INVALID_ROW_RATIO) {
      // R-14: quá 30% dòng lỗi → không tin được Sheet, không archive/upsert dòng nào.
      const percent = Math.round(invalidRatio * 100);
      throw new SheetsError([
        `Tỷ lệ dòng lỗi ${percent}% vượt ngưỡng ${Math.round(MAX_INVALID_ROW_RATIO * 100)}%, giữ nguyên toàn bộ dữ liệu.`,
        rowErrorSummary(parsed),
      ].filter(Boolean).join(' '));
    }
    const counts = await writeSolutions(tx, parsed);
    const result: SyncResult = {
      syncId, status: 'success', totalRows: parsed.totalRows, ...counts, errorMessage: rowErrorSummary(parsed),
    };
    await finishRun(tx, result);
    return result;
  });
}

export async function runSync(pool: Pool, client: SheetsClient, onError: (error: unknown) => void): Promise<SyncResult> {
  const syncId = await claimRun(pool);
  const seen = { totalRows: 0 };
  try {
    return await applySheet(pool, client, syncId, seen);
  } catch (error) {
    if (!(error instanceof SheetsError)) onError(error);
    const result: SyncResult = {
      syncId, status: 'failed', totalRows: seen.totalRows, newAdded: 0, updatedRows: 0, restoredRows: 0,
      errorMessage: error instanceof SheetsError ? error.message : 'Lỗi hệ thống khi ghi dữ liệu đồng bộ.',
    };
    await finishRun(pool, result);
    return result;
  }
}
