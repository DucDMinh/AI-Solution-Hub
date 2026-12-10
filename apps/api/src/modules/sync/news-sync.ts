import type { Pool, PoolClient } from 'pg';
import {
  hasValidClusterHeader, hasValidDealHeader, hasValidNewsHeader, joinDigest, NEWS_COLUMN_COUNT, NEWS_DIGEST_RANGES,
  NEWS_GROUP_LABELS, NEWS_RANGES, parseNewsClusters, parseNewsDeals, parseNewsRows,
  type GridTable, type NewsGroupKey, type NewsRowInput, type SheetRowError,
} from '@aih/core';
import { replaceDigest } from './news-digest-write.ts';
import type { NewsSheetsClient } from './news-sheets-client.ts';
import { SheetsError } from './sheets-client.ts';
import {
  inTransaction, invalidRatioMessage, MAX_INVALID_ROW_RATIO, STALE_MESSAGE, summarizeRowErrors, type LabelledRowError,
} from './sync-shared.ts';

// Tin tức (R-43, R-47) có hai phần độc lập: (a) cụm tin + deal, (b) hai tab bảng giá. Mỗi phần đọc, kiểm guard
// rồi thay toàn bộ trong MỘT transaction; phần lỗi giữ dữ liệu cũ, phần kia vẫn cập nhật. Solutions không dính vào.

export interface NewsOutcome {
  status: 'success' | 'failed';
  totalRows: number;
  importedRows: number;
  errorMessage: string | null;
}

/** Giới hạn thông điệp lưu vào `news_sync_results` (cả hai phần cộng lại). */
const MESSAGE_LIMIT = 1000;
const SYSTEM_MESSAGE = 'Lỗi hệ thống khi ghi dữ liệu.';
const DIGEST_PART = 'Cụm tin';
const PRICING_PART = 'Bảng giá';
const CLUSTER_LABEL = 'Cụm tin';
const DEAL_LABEL = 'Deal';

const UPSERT_RESULT_SQL = `INSERT INTO news_sync_results (sync_id, status, total_rows, imported_rows, error_message)
  VALUES ($1, $2, $3, $4, $5)
  ON CONFLICT (sync_id) DO UPDATE SET status = EXCLUDED.status, total_rows = EXCLUDED.total_rows,
    imported_rows = EXCLUDED.imported_rows, error_message = EXCLUDED.error_message`;

const INSERT_ROW_SQL = `INSERT INTO news_pricing_rows
  (group_key, position, updated_on, provider, model, kind, price_main, price_secondary, cost_estimate, offer, note, source, source_url)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`;

/** Bộ đếm dòng đã đọc của một phần; tăng ngay khi parse để kết quả `failed` vẫn báo đúng số dòng. */
interface Progress {
  totalRows: number;
}

/** Kết quả của phần khi không ném: số dòng đã ghi và cảnh báo dòng lỗi (chưa có tiền tố). */
interface PartResult {
  importedRows: number;
  warning: string | null;
}

interface PartOutcome {
  status: 'success' | 'failed';
  totalRows: number;
  importedRows: number;
  message: string | null;
}

interface TabCheck {
  label: string;
  validRows: number;
  errors: LabelledRowError[];
  invalidRows: number;
  dataRows: number;
}

interface PricingRow extends NewsRowInput {
  sourceUrl: string | null;
}

interface ParsedPricingTab {
  rows: PricingRow[];
  errors: LabelledRowError[];
}

/** Ghép các câu, bỏ phần null (không có chi tiết dòng lỗi). */
function sentence(...parts: (string | null)[]): string {
  return parts.filter((part): part is string => part !== null).join(' ');
}

function labelled(label: string, errors: SheetRowError[]): LabelledRowError[] {
  return errors.map((error) => ({ label, row: error.row, reason: error.reason }));
}

/** R-14/R-47: tab không có dòng hợp lệ, hoặc dòng lỗi vượt 30% mẫu số → ném, phần này không ghi. */
function guardTab(check: TabCheck): void {
  const details = summarizeRowErrors(check.errors);
  if (check.validRows === 0) {
    throw new SheetsError(sentence(`Tab ${check.label} không có dòng hợp lệ nào, giữ nguyên dữ liệu.`, details));
  }
  const ratio = check.invalidRows / check.dataRows;
  if (ratio > MAX_INVALID_ROW_RATIO) {
    throw new SheetsError(sentence(`Tab ${check.label}: ${invalidRatioMessage(ratio)}, giữ nguyên dữ liệu.`, details));
  }
}

function withPart(part: string, body: string): string {
  return `${part}: ${body}`;
}

function clipTo(text: string, budget: number): string {
  return text.length > budget ? `${text.slice(0, budget - 1)}…` : text;
}

/**
 * Ghép thông điệp hai phần trong `MESSAGE_LIMIT`. Tiền tố nằm đầu mỗi phần nên luôn còn (ngân sách mỗi phần
 * không bao giờ nhỏ hơn một nửa). Phần ngắn hơn nửa ngân sách nhường chỗ thừa cho phần dài hơn.
 */
function fitMessages(digest: string | null, pricing: string | null): string | null {
  if (digest === null) return pricing === null ? null : clipTo(pricing, MESSAGE_LIMIT);
  if (pricing === null) return clipTo(digest, MESSAGE_LIMIT);
  const room = MESSAGE_LIMIT - 1; // một khoảng trắng nối hai phần
  if (digest.length + pricing.length <= room) return `${digest} ${pricing}`;
  const half = Math.floor(room / 2);
  let digestBudget = half;
  if (digest.length <= half) digestBudget = digest.length;
  else if (pricing.length <= half) digestBudget = room - pricing.length;
  return `${clipTo(digest, digestBudget)} ${clipTo(pricing, room - digestBudget)}`;
}

/** Khóa dòng log để chắc đợt này chưa bị coi là quá hạn (không ghi đè dữ liệu của đợt sau). */
async function lockRunningSync(tx: PoolClient, syncId: number): Promise<void> {
  const own = await tx.query<{ status: string }>('SELECT status FROM sync_logs WHERE id = $1 FOR UPDATE', [syncId]);
  if (own.rows[0]?.status !== 'running') throw new SheetsError(STALE_MESSAGE);
}

/** Phần cụm tin + deal: header, parse, guard, rồi thay toàn bộ trong một transaction. */
async function syncDigest(pool: Pool, client: NewsSheetsClient, syncId: number, progress: Progress): Promise<PartResult> {
  const tables = await client.readDigestTabs();
  if (!hasValidClusterHeader(tables.cluster.values[0])) {
    throw new SheetsError(`Dòng header của tab Cụm tin không đúng (${NEWS_DIGEST_RANGES.cluster}).`);
  }
  if (!hasValidDealHeader(tables.deal.values[0])) {
    throw new SheetsError(`Dòng header của tab Deal không đúng (${NEWS_DIGEST_RANGES.deal}).`);
  }
  const clusters = parseNewsClusters(tables.cluster);
  const deals = parseNewsDeals(tables.deal);
  progress.totalRows += clusters.totalRows + deals.totalRows;
  const joined = joinDigest(clusters.rows, deals.rows);
  const clusterErrors = labelled(CLUSTER_LABEL, clusters.rowErrors);
  // Deal mồ côi được báo nhưng không tính vào mẫu số của ngưỡng (R-47).
  const dealErrors = labelled(DEAL_LABEL, [...deals.rowErrors, ...joined.orphanErrors].sort((a, b) => a.row - b.row));
  guardTab({
    label: CLUSTER_LABEL, validRows: clusters.rows.length, errors: clusterErrors,
    invalidRows: clusters.rowErrors.length, dataRows: clusters.totalRows,
  });
  guardTab({
    label: DEAL_LABEL, validRows: joined.deals.length, errors: dealErrors,
    invalidRows: deals.rowErrors.length, dataRows: deals.totalRows - joined.orphanErrors.length,
  });
  await inTransaction(pool, async (tx) => {
    await lockRunningSync(tx, syncId);
    await replaceDigest(tx, clusters.rows, joined.deals);
  });
  return {
    importedRows: clusters.rows.length + joined.deals.length,
    warning: summarizeRowErrors([...clusterErrors, ...dealErrors]),
  };
}

/** Parse một tab bảng giá; link của cột Nguồn lấy cùng chỉ số dòng với `position`. */
function parsePricingTab(group: NewsGroupKey, table: GridTable, progress: Progress): ParsedPricingTab {
  const label = NEWS_GROUP_LABELS[group];
  if (!hasValidNewsHeader(group, table.values[0])) {
    throw new SheetsError(`Dòng header của tab ${label} không đúng ${NEWS_COLUMN_COUNT[group]} cột (${NEWS_RANGES[group]}).`);
  }
  const parsed = parseNewsRows(group, table.values.slice(1));
  progress.totalRows += parsed.totalRows;
  const errors = labelled(label, parsed.rowErrors);
  guardTab({ label, validRows: parsed.rows.length, errors, invalidRows: errors.length, dataRows: parsed.totalRows });
  // Cột Nguồn là cột cuối của tab: I ở Model Ảnh, J ở Chat & Sub.
  const sourceColumn = NEWS_COLUMN_COUNT[group] - 1;
  const rows = parsed.rows.map((row) => ({ ...row, sourceUrl: table.links[row.position - 1]?.[sourceColumn] ?? null }));
  return { rows, errors };
}

async function replaceGroup(tx: PoolClient, group: NewsGroupKey, rows: PricingRow[]): Promise<void> {
  await tx.query('DELETE FROM news_pricing_rows WHERE group_key = $1', [group]);
  for (const row of rows) {
    await tx.query(INSERT_ROW_SQL, [
      group, row.position, row.updatedOn, row.provider, row.model, row.kind, row.priceMain,
      row.priceSecondary, row.costEstimate, row.offer, row.note, row.source, row.sourceUrl,
    ]);
  }
}

/** Phần bảng giá: hai tab được kiểm trước, rồi thay cả hai nhóm trong một transaction. */
async function syncPricing(pool: Pool, client: NewsSheetsClient, syncId: number, progress: Progress): Promise<PartResult> {
  const tables = await client.readPricingTabs();
  const image = parsePricingTab('image', tables.image, progress);
  const chat = parsePricingTab('chat', tables.chat, progress);
  await inTransaction(pool, async (tx) => {
    await lockRunningSync(tx, syncId);
    await replaceGroup(tx, 'image', image.rows);
    await replaceGroup(tx, 'chat', chat.rows);
  });
  return {
    importedRows: image.rows.length + chat.rows.length,
    warning: summarizeRowErrors([...image.errors, ...chat.errors]),
  };
}

/** Chạy một phần và đổi kết quả thành `PartOutcome`; không bao giờ ném. Lỗi không phải guard được log và thay bằng thông điệp chung. */
async function settlePart(
  part: string,
  onError: (error: unknown) => void,
  work: (progress: Progress) => Promise<PartResult>,
): Promise<PartOutcome> {
  const progress: Progress = { totalRows: 0 };
  try {
    const result = await work(progress);
    return {
      status: 'success',
      totalRows: progress.totalRows,
      importedRows: result.importedRows,
      message: result.warning === null ? null : withPart(part, result.warning),
    };
  } catch (error) {
    if (!(error instanceof SheetsError)) onError(error);
    const body = error instanceof SheetsError ? error.message : SYSTEM_MESSAGE;
    return { status: 'failed', totalRows: progress.totalRows, importedRows: 0, message: withPart(part, body) };
  }
}

/** Gộp hai phần thành một kết quả: `failed` nếu có phần lỗi; số dòng là tổng. */
function combine(digest: PartOutcome, pricing: PartOutcome): NewsOutcome {
  const failed = digest.status === 'failed' || pricing.status === 'failed';
  return {
    status: failed ? 'failed' : 'success',
    totalRows: digest.totalRows + pricing.totalRows,
    importedRows: digest.importedRows + pricing.importedRows,
    errorMessage: fitMessages(digest.message, pricing.message),
  };
}

/** Một dòng kết quả tổng hợp, ghi sau khi mọi transaction dữ liệu đã kết thúc. Lỗi ở đây chỉ được log. */
async function recordResult(pool: Pool, syncId: number, outcome: NewsOutcome, onError: (error: unknown) => void): Promise<void> {
  try {
    await pool.query(UPSERT_RESULT_SQL, [syncId, outcome.status, outcome.totalRows, outcome.importedRows, outcome.errorMessage]);
  } catch (error) {
    onError(error);
  }
}

/**
 * Đồng bộ Tin tức độc lập với Solutions: không bao giờ ném. Hai phần chạy tuần tự, mỗi phần có transaction
 * riêng; lỗi một phần không rollback phần kia và không ảnh hưởng Solutions.
 */
export async function syncNews(pool: Pool, client: NewsSheetsClient, syncId: number, onError: (error: unknown) => void): Promise<NewsOutcome> {
  const digest = await settlePart(DIGEST_PART, onError, (progress) => syncDigest(pool, client, syncId, progress));
  const pricing = await settlePart(PRICING_PART, onError, (progress) => syncPricing(pool, client, syncId, progress));
  const outcome = combine(digest, pricing);
  await recordResult(pool, syncId, outcome, onError);
  return outcome;
}
