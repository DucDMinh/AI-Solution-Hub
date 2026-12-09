import type { Pool, PoolClient } from 'pg';
import {
  hasValidNewsHeader, NEWS_COLUMN_COUNT, NEWS_GROUP_LABELS, NEWS_GROUPS, NEWS_RANGES, parseNewsRows,
  type NewsGroupKey, type NewsRowInput,
} from '@aih/core';
import type { NewsSheetsClient } from './news-sheets-client.ts';
import { SheetsError } from './sheets-client.ts';
import {
  inTransaction, invalidRatioMessage, MAX_INVALID_ROW_RATIO, STALE_MESSAGE, summarizeRowErrors, type LabelledRowError,
} from './sync-shared.ts';

export interface NewsOutcome {
  status: 'success' | 'failed';
  totalRows: number;
  importedRows: number;
  errorMessage: string | null;
}

interface ParsedGroups {
  rows: Record<NewsGroupKey, NewsRowInput[]>;
  rowErrors: LabelledRowError[];
  totalRows: number;
}

/** Thông điệp lưu vào log bị cắt để một tên tab/lỗi dài bất thường không làm phình bảng. */
const MAX_MESSAGE_LENGTH = 1000;
const SYSTEM_ERROR_MESSAGE = 'Lỗi hệ thống khi ghi dữ liệu Tin tức.';

function clip(message: string): string {
  return message.length > MAX_MESSAGE_LENGTH ? `${message.slice(0, MAX_MESSAGE_LENGTH - 1)}…` : message;
}

/**
 * Parse và kiểm guard hai nhóm; ném `SheetsError` (không ghi gì) nếu bất kỳ nhóm nào không tin được.
 * `seen.totalRows` cộng dồn để báo cáo `failed` vẫn có số dòng đã đếm.
 */
function parseAndGuard(tabs: Record<NewsGroupKey, unknown[][]>, seen: { totalRows: number }): ParsedGroups {
  const parsedGroups: ParsedGroups = { rows: { image: [], chat: [] }, rowErrors: [], totalRows: 0 };
  for (const group of NEWS_GROUPS) {
    const label = NEWS_GROUP_LABELS[group];
    const [header, ...rows] = tabs[group];
    if (!hasValidNewsHeader(group, header)) {
      throw new SheetsError(`Dòng header của tab ${label} không đúng ${NEWS_COLUMN_COUNT[group]} cột (${NEWS_RANGES[group]}).`);
    }
    const parsed = parseNewsRows(group, rows);
    seen.totalRows += parsed.totalRows;
    const errors = parsed.rowErrors.map((error) => ({ label, row: error.row, reason: error.reason }));
    if (parsed.rows.length === 0) {
      throw new SheetsError([`Tab ${label} không có dòng hợp lệ nào, giữ nguyên dữ liệu.`, summarizeRowErrors(errors)].filter(Boolean).join(' '));
    }
    const invalidRatio = parsed.rowErrors.length / parsed.totalRows;
    if (invalidRatio > MAX_INVALID_ROW_RATIO) {
      throw new SheetsError([
        `Tab ${label}: ${invalidRatioMessage(invalidRatio)}, giữ nguyên dữ liệu Tin tức.`,
        summarizeRowErrors(errors),
      ].filter(Boolean).join(' '));
    }
    parsedGroups.rows[group] = parsed.rows;
    parsedGroups.rowErrors.push(...errors);
    parsedGroups.totalRows += parsed.totalRows;
  }
  return parsedGroups;
}

const INSERT_ROW_SQL = `INSERT INTO news_pricing_rows
  (group_key, position, updated_on, provider, model, kind, price_main, price_secondary, cost_estimate, offer, note, source)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`;

const UPSERT_RESULT_SQL = `INSERT INTO news_sync_results (sync_id, status, total_rows, imported_rows, error_message)
  VALUES ($1, $2, $3, $4, $5)
  ON CONFLICT (sync_id) DO UPDATE SET status = EXCLUDED.status, total_rows = EXCLUDED.total_rows,
    imported_rows = EXCLUDED.imported_rows, error_message = EXCLUDED.error_message`;

async function replaceGroup(tx: PoolClient, group: NewsGroupKey, rows: NewsRowInput[]): Promise<void> {
  await tx.query('DELETE FROM news_pricing_rows WHERE group_key = $1', [group]);
  for (const row of rows) {
    await tx.query(INSERT_ROW_SQL, [
      group, row.position, row.updatedOn, row.provider, row.model, row.kind, row.priceMain,
      row.priceSecondary, row.costEstimate, row.offer, row.note, row.source,
    ]);
  }
}

/**
 * Thay toàn bộ cả hai nhóm trong MỘT transaction: tất cả hoặc không giữa hai nhóm. Khóa dòng log để
 * chắc đợt này chưa bị coi là quá hạn (không ghi đè dữ liệu của đợt sau).
 */
async function writeNews(pool: Pool, syncId: number, parsed: ParsedGroups): Promise<NewsOutcome> {
  const importedRows = parsed.rows.image.length + parsed.rows.chat.length;
  const outcome: NewsOutcome = {
    status: 'success', totalRows: parsed.totalRows, importedRows, errorMessage: summarizeRowErrors(parsed.rowErrors),
  };
  await inTransaction(pool, async (tx) => {
    const own = await tx.query<{ status: string }>('SELECT status FROM sync_logs WHERE id = $1 FOR UPDATE', [syncId]);
    if (own.rows[0]?.status !== 'running') throw new SheetsError(STALE_MESSAGE);
    for (const group of NEWS_GROUPS) await replaceGroup(tx, group, parsed.rows[group]);
    await tx.query(UPSERT_RESULT_SQL, [syncId, outcome.status, outcome.totalRows, outcome.importedRows, outcome.errorMessage]);
  });
  return outcome;
}

/** Ghi kết quả `failed` bằng query riêng (transaction ghi dữ liệu đã rollback). Lỗi ở đây chỉ được log. */
async function recordFailure(pool: Pool, syncId: number, outcome: NewsOutcome, onError: (error: unknown) => void): Promise<void> {
  try {
    await pool.query(UPSERT_RESULT_SQL, [syncId, outcome.status, outcome.totalRows, 0, outcome.errorMessage]);
  } catch (error) {
    onError(error);
  }
}

/**
 * Đồng bộ Tin tức độc lập với Solutions: không bao giờ ném. Mọi lỗi (Sheet, guard, DB, bảng chưa migrate)
 * thành `failed`; dữ liệu Tin tức cũ giữ nguyên vì không có DELETE nào được commit.
 */
export async function syncNews(pool: Pool, client: NewsSheetsClient, syncId: number, onError: (error: unknown) => void): Promise<NewsOutcome> {
  const seen = { totalRows: 0 };
  try {
    return await writeNews(pool, syncId, parseAndGuard(await client.readTabs(), seen));
  } catch (error) {
    if (!(error instanceof SheetsError)) onError(error);
    const failed: NewsOutcome = {
      status: 'failed', totalRows: seen.totalRows, importedRows: 0,
      errorMessage: clip(error instanceof SheetsError ? error.message : SYSTEM_ERROR_MESSAGE),
    };
    await recordFailure(pool, syncId, failed, onError);
    return failed;
  }
}
