import type { SheetRowError } from './parse.ts';
import type { NewsGroupKey } from './news.ts';
import type { GridTable } from './grid.ts';

/**
 * Parser hai tab "Cụm tin" và "Deal chi tiết" (CR-035, R-43). Tách khỏi `news.ts` (bảng giá) vì
 * khác cấu trúc: cụm tin có bài tổng hợp, deal có link và khoá cụm. Không import `@aih/contracts`.
 */
export type { NewsGroupKey };

export const NEWS_DIGEST_DEFAULT_TABS = { cluster: 'Cum Tin Tong Hop', deal: 'Deal Giam Gia Chi Tiet' };
export const NEWS_DIGEST_RANGES = { cluster: 'A:G', deal: 'A:K' };

export interface NewsClusterInput {
  position: number;
  clusterKey: string;
  code: string;
  /** YYYY-MM-DD. */
  updatedOn: string;
  title: string;
  imageSummary: string;
  chatSummary: string;
  digest: string;
}

export interface NewsDealInput {
  position: number;
  clusterKey: string;
  clusterCode: string;
  updatedOn: string;
  group: NewsGroupKey;
  provider: string;
  name: string;
  originalPrice: string;
  dealPrice: string;
  saving: string;
  howTo: string;
  conditions: string;
  linkLabel: string;
  linkUrl: string | null;
}

export interface ParsedDigestRows<T> {
  rows: T[];
  rowErrors: SheetRowError[];
  totalRows: number;
}

/** Từ khóa neo (đã bỏ dấu) theo vị trí cột; cột E, F, G của tab cụm là tóm tắt, vẫn bắt buộc có header. */
const CLUSTER_HEADER_KEYWORDS = ['ma cum tin', 'ngay cap nhat', 'tieu de', 'so deal', 'tong quan anh', 'tong quan chat', 'bai tong hop'];
const DEAL_HEADER_KEYWORDS = ['ma cum tin', 'ngay cap nhat', 'nhom', 'nha cung cap', 'ten deal', 'gia goc', 'gia sau giam', 'tiet kiem', 'chi tiet', 'dieu kien', 'link'];

const GROUP_BY_LABEL = new Map<string, NewsGroupKey>([['anh (api)', 'image'], ['chat & sub', 'chat']]);

class DigestRowError extends Error {}

interface DigestRow {
  position: number;
  values: unknown[];
  text: string[];
  links: (string | null)[];
}

/** Bỏ dấu, `đ`→`d` (NFD không tách `đ`), chữ thường, gộp khoảng trắng. Bản sao có chủ đích của `news.ts` (scope không cho sửa file đó). */
function fold(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function hasHeaderKeywords(keywords: readonly string[], header: unknown[] | undefined): boolean {
  return keywords.every((keyword, index) => fold(header?.[index]).includes(keyword));
}

export function hasValidClusterHeader(header: unknown[] | undefined): boolean {
  return hasHeaderKeywords(CLUSTER_HEADER_KEYWORDS, header);
}

export function hasValidDealHeader(header: unknown[] | undefined): boolean {
  return hasHeaderKeywords(DEAL_HEADER_KEYWORDS, header);
}

/** Khoá so khớp cụm: mã đã bỏ dấu, chữ thường, gộp khoảng trắng. */
export function clusterKeyOf(code: string): string {
  return fold(code);
}

/** Postgres không nhận ký tự NUL trong text; chữ giữ nguyên văn, không trim. */
function rawText(row: DigestRow, index: number): string {
  return (row.text[index] ?? '').replaceAll('\u0000', '');
}

function columnLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

function isBlankText(value: string): boolean {
  return value.trim() === '';
}

function isBlankRow(text: string[], ignoredColumns: readonly number[]): boolean {
  return text.every((value, index) => ignoredColumns.includes(index) || isBlankText(value));
}

/** Cột D (số deal) của tab cụm: công thức đếm kéo sẵn nên một mình không làm dòng thành dữ liệu. */
const CLUSTER_IGNORED_BLANK_COLUMNS = [3];

/** Dòng có cột A (bỏ dấu) bắt đầu bằng "Tổng cộng" là dòng tổng, không phải dữ liệu. */
function isTotalRow(text: string[]): boolean {
  return fold(text[0]).startsWith('tong cong');
}

/**
 * Dòng dữ liệu đã bỏ header, dòng trống và dòng tổng; `position` là số dòng thật trên Sheet.
 * `ignoredBlankColumns` là cột không tính khi xét dòng trống (cột D của tab cụm là công thức đếm kéo sẵn).
 */
function dataRows(table: GridTable, ignoredBlankColumns: readonly number[] = []): DigestRow[] {
  const rows: DigestRow[] = [];
  table.text.forEach((text, index) => {
    if (index === 0 || isBlankRow(text, ignoredBlankColumns) || isTotalRow(text)) return;
    rows.push({ position: index + 1, values: table.values[index] ?? [], text, links: table.links[index] ?? [] });
  });
  return rows;
}

function requiredText(row: DigestRow, index: number, label: string): string {
  const value = rawText(row, index).trim();
  if (value === '') throw new DigestRowError(`thiếu ${label} (cột ${columnLetter(index)})`);
  return value;
}

function serialToDate(serial: number): string | null {
  const SERIAL_EPOCH_MS = Date.UTC(1899, 11, 30);
  const MAX_SERIAL = 2_958_465; // 9999-12-31
  const days = Math.floor(serial);
  if (!Number.isFinite(serial) || days < 1 || days > MAX_SERIAL) return null;
  return new Date(SERIAL_EPOCH_MS + days * 86_400_000).toISOString().slice(0, 10);
}

function calendarDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
}

/** Số serial (từ `values`), ISO `YYYY-MM-DD` hoặc `dd/mm/yyyy` (thứ tự Việt Nam). */
function dateOf(raw: unknown): string | null {
  if (typeof raw === 'number') return serialToDate(raw);
  const text = String(raw ?? '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) return calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const vietnamese = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  return vietnamese ? calendarDate(Number(vietnamese[3]), Number(vietnamese[2]), Number(vietnamese[1])) : null;
}

/** Cột B (ngày) đọc từ `values` vì là serial DATE; ô trống báo thiếu, ô sai định dạng báo không hợp lệ. */
function requiredDate(row: DigestRow): string {
  if (isBlankText(rawText(row, 1))) throw new DigestRowError('thiếu ngày cập nhật (cột B)');
  const date = dateOf(row.values[1]);
  if (date === null) throw new DigestRowError('ngày cập nhật không hợp lệ (cột B)');
  return date;
}

function clusterOf(row: DigestRow): NewsClusterInput {
  const code = requiredText(row, 0, 'mã cụm');
  return {
    position: row.position,
    clusterKey: clusterKeyOf(code),
    code,
    updatedOn: requiredDate(row),
    title: requiredText(row, 2, 'tiêu đề'),
    imageSummary: rawText(row, 4),
    chatSummary: rawText(row, 5),
    digest: rawText(row, 6),
  };
}

/** Chỉ dòng hợp lệ mới được giữ `code` để kiểm trùng; dòng trùng là lỗi, giữ dòng đầu. */
export function parseNewsClusters(table: GridTable): ParsedDigestRows<NewsClusterInput> {
  const rows = dataRows(table, CLUSTER_IGNORED_BLANK_COLUMNS);
  const result: ParsedDigestRows<NewsClusterInput> = { rows: [], rowErrors: [], totalRows: rows.length };
  const firstRowByKey = new Map<string, number>();
  for (const row of rows) {
    try {
      const cluster = clusterOf(row);
      const firstRow = firstRowByKey.get(cluster.clusterKey);
      if (firstRow !== undefined) throw new DigestRowError(`trùng mã cụm ${cluster.code} (đã có ở dòng ${firstRow})`);
      firstRowByKey.set(cluster.clusterKey, row.position);
      result.rows.push(cluster);
    } catch (error) {
      if (!(error instanceof DigestRowError)) throw error;
      result.rowErrors.push({ row: row.position, reason: error.message });
    }
  }
  return result;
}

function groupOf(row: DigestRow): NewsGroupKey {
  const group = GROUP_BY_LABEL.get(fold(requiredText(row, 2, 'nhóm')));
  if (!group) throw new DigestRowError('nhóm không hợp lệ (cột C)');
  return group;
}

function dealOf(row: DigestRow): NewsDealInput {
  const clusterCode = requiredText(row, 0, 'mã cụm');
  const updatedOn = requiredDate(row);
  const group = groupOf(row);
  const provider = requiredText(row, 3, 'nhà cung cấp');
  const name = requiredText(row, 4, 'tên deal');
  return {
    position: row.position,
    clusterKey: clusterKeyOf(clusterCode),
    clusterCode,
    updatedOn,
    group,
    provider,
    name,
    originalPrice: rawText(row, 5),
    dealPrice: rawText(row, 6),
    saving: rawText(row, 7),
    howTo: rawText(row, 8),
    conditions: rawText(row, 9),
    linkLabel: rawText(row, 10),
    linkUrl: row.links[10] ?? null,
  };
}

/** Deal không có cụm khớp vẫn được giữ ở đây; `joinDigest` mới tách ra làm lỗi mồ côi. */
export function parseNewsDeals(table: GridTable): ParsedDigestRows<NewsDealInput> {
  const rows = dataRows(table);
  const result: ParsedDigestRows<NewsDealInput> = { rows: [], rowErrors: [], totalRows: rows.length };
  for (const row of rows) {
    try {
      result.rows.push(dealOf(row));
    } catch (error) {
      if (!(error instanceof DigestRowError)) throw error;
      result.rowErrors.push({ row: row.position, reason: error.message });
    }
  }
  return result;
}

/**
 * Deal có mã cụm không khớp cụm nào thì tách thành lỗi dòng riêng, không tính vào ngưỡng lỗi của tab.
 * Giữ thứ tự dòng của deal hợp lệ.
 */
export function joinDigest(
  clusters: NewsClusterInput[],
  deals: NewsDealInput[],
): { deals: NewsDealInput[]; orphanErrors: SheetRowError[] } {
  const clusterKeys = new Set(clusters.map((cluster) => cluster.clusterKey));
  const joined: NewsDealInput[] = [];
  const orphanErrors: SheetRowError[] = [];
  for (const deal of deals) {
    if (clusterKeys.has(deal.clusterKey)) joined.push(deal);
    else orphanErrors.push({ row: deal.position, reason: `không tìm thấy cụm ${deal.clusterCode}` });
  }
  return { deals: joined, orphanErrors };
}
