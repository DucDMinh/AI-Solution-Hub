import type { Pool, PoolClient } from 'pg';
import { hasValidHeader, parseSheetRows, type ParsedSheet, type SheetSolution, type SheetTagDefinition } from '@aih/core';
import { ApiError } from '../../plugins/errors.ts';
import { assignTagColors } from '../tags/colors.ts';
import type { Notifier } from '../notifications/config.ts';
import { dispatchPending, enqueueNewSolutions } from '../notifications/outbox.ts';
import { SheetsError, type SheetsClient } from './sheets-client.ts';
import type { NewsSheetsClient } from './news-sheets-client.ts';
import { syncNews, type NewsOutcome } from './news-sync.ts';
import {
  inTransaction, invalidRatioMessage, lockSolutionTags, MAX_INVALID_ROW_RATIO, STALE_AFTER_MINUTES, STALE_MESSAGE, summarizeRowErrors,
} from './sync-shared.ts';

export { STALE_AFTER_MINUTES, STALE_MESSAGE };

const SYNC_LOCK_KEY = 815_141_520;

export interface SyncResult {
  syncId: number;
  /** Kết quả của Solutions (tương thích ngược); Tin tức báo riêng ở `news`. */
  status: 'success' | 'failed';
  totalRows: number;
  newAdded: number;
  updatedRows: number;
  restoredRows: number;
  errorMessage: string | null;
  /** Chỉ có khi Tin tức đã chạy (cấu hình đủ); bỏ qua thì không có trường này. */
  news?: NewsOutcome;
}

type Counts = Pick<SyncResult, 'newAdded' | 'updatedRows' | 'restoredRows'>;
type SolutionsOutcome = Omit<SyncResult, 'syncId' | 'news'>;

interface SolutionWrite {
  counts: Counts;
  /** Id bài mới (chưa có trong DB), đúng thứ tự dòng trên Sheet. */
  newIds: string[];
  /** DB đã có giải pháp trước đợt này; DB trống (lần nạp đầu) thì không thông báo cả đợt. */
  hadSolutionsBefore: boolean;
}

/** Ghi bài mới vào thông báo, trong cùng transaction của đợt đồng bộ. */
type EnqueueNew = (tx: PoolClient, solutionIds: string[]) => Promise<void>;

/**
 * Log riêng của thông báo: lỗi gửi/hàng chờ Telegram không phải lỗi đồng bộ (đợt vẫn `success`),
 * nên không được đi qua `onError` (nhãn "sync failed") để người vận hành phân biệt được.
 */
export type NotifyErrorLogger = (message: string, level: 'warn' | 'error') => void;

export interface NotifyOptions {
  notifier: Notifier;
  onNotifyError: NotifyErrorLogger;
}

const NOTIFY_SAVEPOINT = 'notify_enqueue';

/** Nguồn kích hoạt lượt đồng bộ — ghi vào `sync_logs.trigger_type` (CR-027). */
export type SyncTrigger = 'cron' | 'manual';

/**
 * Giữ chỗ bằng bản ghi `running`. Advisory lock cấp transaction (không phải cấp phiên, vì
 * transaction pooler đổi phiên) làm cho bước kiểm-và-tạo nguyên tử.
 */
async function claimRun(pool: Pool, triggerType: SyncTrigger): Promise<number> {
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
      'INSERT INTO sync_logs (trigger_type, status, started_at) VALUES ($1, $2, NOW()) RETURNING id',
      [triggerType, 'running'],
    );
    return (inserted.rows[0] as { id: number }).id;
  });
}

// R-12: feasibility, internal_note, is_shortlisted, is_liked, is_read, custom_tags, evaluated_at không có mặt ở đây.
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

async function writeSolutions(client: PoolClient, parsed: ParsedSheet): Promise<SolutionWrite> {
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
  const newIds: string[] = [];
  for (const item of parsed.solutions) {
    const archived = archivedById.get(item.id);
    if (archived === undefined) {
      counts.newAdded += 1;
      newIds.push(item.id);
    } else if (archived) counts.restoredRows += 1;
    else counts.updatedRows += 1;
    await client.query(UPSERT_SQL, upsertParams(item));
  }
  await client.query(
    'UPDATE ai_solutions SET is_archived = TRUE, synced_at = NOW() WHERE is_archived = FALSE AND NOT (id = ANY($1::text[]))',
    [parsed.solutions.map((item) => item.id)],
  );
  return { counts, newIds, hadSolutionsBefore: existing.rows.length > 0 };
}

function rowErrorSummary(parsed: ParsedSheet): string | null {
  return summarizeRowErrors(parsed.rowErrors);
}

async function finishRun(client: Pool, result: SyncResult): Promise<void> {
  await client.query(
    `UPDATE sync_logs SET status = $2, finished_at = NOW(), total_rows = $3, new_added = $4,
       updated_rows = $5, restored_rows = $6, error_message = $7 WHERE id = $1`,
    [result.syncId, result.status, result.totalRows, result.newAdded, result.updatedRows, result.restoredRows, result.errorMessage],
  );
}

/**
 * Lỗi enqueue thông báo không được làm hỏng đợt đồng bộ: chỉ rollback đúng savepoint này rồi báo log,
 * còn upsert Solutions vẫn commit như chưa có thông báo.
 */
async function enqueueInSavepoint(tx: PoolClient, solutionIds: string[], syncId: number, onNotifyError: NotifyErrorLogger): Promise<void> {
  if (solutionIds.length === 0) return;
  await tx.query(`SAVEPOINT ${NOTIFY_SAVEPOINT}`);
  try {
    await enqueueNewSolutions(tx, solutionIds, syncId);
    await tx.query(`RELEASE SAVEPOINT ${NOTIFY_SAVEPOINT}`);
  } catch (error) {
    await tx.query(`ROLLBACK TO SAVEPOINT ${NOTIFY_SAVEPOINT}`);
    onNotifyError(`Ghi hàng chờ thông báo lỗi: ${describeError(error)}`, 'error');
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : 'lỗi không xác định';
}

/**
 * Fetch, parse và ghi toàn bộ Solutions trong một transaction. Ném lỗi trước khi ghi nếu dữ liệu nguồn không tin được.
 * Không ghi kết quả vào `sync_logs`: dòng log phải còn `running` cho tới hết bước Tin tức (xem `runSync`).
 */
async function applySheet(
  pool: Pool,
  client: SheetsClient,
  syncId: number,
  seen: { totalRows: number },
  enqueueNew: EnqueueNew | null,
): Promise<SolutionsOutcome> {
  const [header, ...rows] = await client.readRows();
  if (!hasValidHeader(header)) throw new SheetsError('Dòng header của tab Solutions không đúng 21 cột A–U.');

  return inTransaction(pool, async (tx) => {
    // Khóa dòng log: nếu đợt này đã bị coi là quá hạn thì không được ghi đè dữ liệu của đợt sau.
    const own = await tx.query<{ status: string }>('SELECT status FROM sync_logs WHERE id = $1 FOR UPDATE', [syncId]);
    if (own.rows[0]?.status !== 'running') throw new SheetsError(STALE_MESSAGE);
    await lockSolutionTags(tx);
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
      throw new SheetsError([
        `${invalidRatioMessage(invalidRatio)}, giữ nguyên toàn bộ dữ liệu.`,
        rowErrorSummary(parsed),
      ].filter(Boolean).join(' '));
    }
    const written = await writeSolutions(tx, parsed);
    // Lần nạp đầu (DB trống) không thông báo cả đợt: toàn bộ bài là "mới" nhưng không phải bài mới của Sheet.
    if (enqueueNew && written.hadSolutionsBefore) await enqueueNew(tx, written.newIds);
    // Thẻ Sheet mới (device_tag) có definition và màu ngay trong giao dịch này, dưới cùng lock thẻ.
    await assignTagColors(tx);
    return { status: 'success', totalRows: parsed.totalRows, ...written.counts, errorMessage: rowErrorSummary(parsed) };
  });
}

/** Không bao giờ ném: lỗi được đổi thành kết quả `failed` để bước Tin tức vẫn chạy. */
async function syncSolutions(
  pool: Pool,
  client: SheetsClient,
  syncId: number,
  onError: (error: unknown) => void,
  enqueueNew: EnqueueNew | null,
): Promise<SolutionsOutcome> {
  const seen = { totalRows: 0 };
  try {
    return await applySheet(pool, client, syncId, seen, enqueueNew);
  } catch (error) {
    if (!(error instanceof SheetsError)) onError(error);
    return {
      status: 'failed', totalRows: seen.totalRows, newAdded: 0, updatedRows: 0, restoredRows: 0,
      errorMessage: error instanceof SheetsError ? error.message : 'Lỗi hệ thống khi ghi dữ liệu đồng bộ.',
    };
  }
}

export interface SyncHooks {
  /** Chạy ngay sau khi Solutions đã commit (hoặc thất bại), trước Tin tức và `finishRun`. */
  onSolutionsSettled?: () => void;
}

/**
 * Một claim, một advisory lock, một dòng `sync_logs`. Solutions rồi Tin tức (độc lập, lỗi bên này không
 * kéo bên kia), và `finishRun` đúng một lần ở cuối để dòng log còn `running` suốt cả lượt (chặn lượt POST khác).
 * Gửi Telegram chạy SAU `finishRun` để không giữ khóa đồng bộ; nếu `finishRun` lỗi thì không gửi.
 */
export async function runSync(
  pool: Pool,
  client: SheetsClient,
  onError: (error: unknown) => void,
  newsClient: NewsSheetsClient | null = null,
  triggerType: SyncTrigger = 'manual',
  notify: NotifyOptions | null = null,
  hooks: SyncHooks | null = null,
): Promise<SyncResult> {
  const syncId = await claimRun(pool, triggerType);
  const enqueueNew: EnqueueNew | null = notify
    ? (tx, solutionIds) => enqueueInSavepoint(tx, solutionIds, syncId, notify.onNotifyError)
    : null;
  const solutions = await syncSolutions(pool, client, syncId, onError, enqueueNew);
  // Web tải lại khi `finishRun` làm trạng thái hết `running`; phải vô hiệu cache TRƯỚC lúc đó (CR-063 §4).
  hooks?.onSolutionsSettled?.();
  const news = newsClient ? await syncNews(pool, newsClient, syncId, onError) : null;
  const result: SyncResult = { syncId, ...solutions, ...(news ? { news } : {}) };
  let finished = false;
  try {
    await finishRun(pool, result);
    finished = true;
  } catch (error) {
    // Dữ liệu đã commit; vẫn trả kết quả thật. Log kẹt `running` tự hết hạn sau STALE_AFTER_MINUTES.
    onError(error);
  }
  if (finished && notify) {
    // dispatchPending không ném; lỗi gửi nằm trong dòng `sent`/`failed` và được gửi lại ở đợt sau.
    await dispatchPending(pool, notify.notifier, (message) => notify.onNotifyError(message, 'warn'));
  }
  return result;
}
