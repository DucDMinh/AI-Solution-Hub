import type { SheetRowError } from './parse.ts';

/**
 * Parser nguồn "Tin tức" (CR-023, R-43): hai tab của một spreadsheet riêng.
 * Tách khỏi `parse.ts` để Solutions (R-09) không bị đụng; hai nguồn chỉ chung kiểu `SheetRowError`.
 */

export const NEWS_GROUPS = ['image', 'chat'] as const;
export type NewsGroupKey = (typeof NEWS_GROUPS)[number];

export const NEWS_GROUP_LABELS: Record<NewsGroupKey, string> = { image: 'Model Ảnh', chat: 'Chat & Sub' };
/** Tên tab mặc định; ghi đè bằng `GOOGLE_NEWS_IMAGE_TAB` / `GOOGLE_NEWS_CHAT_TAB` ở tầng API. */
export const NEWS_DEFAULT_TABS: Record<NewsGroupKey, string> = { image: 'Model Anh (API)', chat: 'Model Chat & Sub' };
export const NEWS_COLUMN_COUNT: Record<NewsGroupKey, number> = { image: 9, chat: 10 };
export const NEWS_RANGES: Record<NewsGroupKey, string> = { image: 'A:I', chat: 'A:J' };

type NewsField =
  | 'updatedOn' | 'provider' | 'model' | 'kind' | 'priceMain' | 'priceSecondary'
  | 'costEstimate' | 'offer' | 'note' | 'source';

/** Thứ tự cột của từng tab (vị trí cố định, không dò theo tên). */
const NEWS_FIELDS: Record<NewsGroupKey, readonly NewsField[]> = {
  image: ['updatedOn', 'provider', 'model', 'kind', 'priceMain', 'costEstimate', 'offer', 'note', 'source'],
  chat: ['updatedOn', 'provider', 'model', 'kind', 'priceMain', 'priceSecondary', 'costEstimate', 'offer', 'note', 'source'],
};

/** Từ khóa neo (đã bỏ dấu, chữ thường) phải xuất hiện trong ô header cùng vị trí. */
const NEWS_HEADER_KEYWORDS: Record<NewsGroupKey, readonly string[]> = {
  image: ['ngay', 'nha cung cap', 'model', 'loai', 'don gia', 'chi phi', 'uu dai', 'dieu kien', 'nguon'],
  chat: ['ngay', 'nha cung cap', 'model', 'loai', 'gia input', 'gia output', 'chi phi', 'uu dai', 'luu y', 'nguon'],
};

const FIELD_LABELS: Record<NewsField, string> = {
  updatedOn: 'ngày cập nhật', provider: 'nhà cung cấp', model: 'model', kind: 'loại',
  priceMain: 'giá chính', priceSecondary: 'giá phụ', costEstimate: 'chi phí dự tính',
  offer: 'ưu đãi', note: 'lưu ý', source: 'nguồn',
};

const REQUIRED_FIELDS: readonly NewsField[] = ['updatedOn', 'provider', 'model', 'kind', 'priceMain'];

export interface NewsRowInput {
  /** Số dòng thật trên Sheet (dòng 1 là header); duy nhất và đúng thứ tự trong từng nhóm. */
  position: number;
  /** YYYY-MM-DD. */
  updatedOn: string;
  provider: string;
  model: string;
  kind: string;
  /** Số canonical (`0.0011`, `0`) hoặc `N/A`. */
  priceMain: string;
  priceSecondary: string | null;
  costEstimate: string | null;
  offer: string;
  note: string;
  source: string;
}

export interface ParsedNews {
  rows: NewsRowInput[];
  rowErrors: SheetRowError[];
  totalRows: number;
}

class NewsRowError extends Error {}

/** Bỏ dấu, `đ`→`d` (NFD không tách `đ`), chữ thường, gộp khoảng trắng. Không dùng slug để giữ dấu cách. */
function fold(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasValidNewsHeader(group: NewsGroupKey, header: unknown[] | undefined): boolean {
  return NEWS_HEADER_KEYWORDS[group].every((keyword, index) => fold(header?.[index]).includes(keyword));
}

function columnLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

function calendarDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
}

const SERIAL_EPOCH_MS = Date.UTC(1899, 11, 30);
const MAX_SERIAL = 2_958_465; // 9999-12-31
const DAY_MS = 86_400_000;

/** Số serial Google/Excel: phần thập phân (giờ) bị bỏ. */
function dateFromSerial(serial: number): string | null {
  const days = Math.floor(serial);
  if (!Number.isFinite(serial) || days < 1 || days > MAX_SERIAL) return null;
  return new Date(SERIAL_EPOCH_MS + days * DAY_MS).toISOString().slice(0, 10);
}

function dateOf(raw: unknown): string | null {
  if (typeof raw === 'number') return dateFromSerial(raw);
  const text = String(raw ?? '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) return calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  // Thứ tự Việt Nam: ngày/tháng/năm.
  const vietnamese = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  return vietnamese ? calendarDate(Number(vietnamese[3]), Number(vietnamese[2]), Number(vietnamese[1])) : null;
}

/** `String(1e-7)` ra dạng mũ nên mở rộng lại; giá trị quá lớn bị từ chối thay vì lưu dạng mũ. */
function canonicalNumber(value: number): string | null {
  const text = String(value);
  if (!/e/i.test(text)) return text;
  const expanded = value.toFixed(20);
  return /e/i.test(expanded) ? null : expanded.replace(/\.?0+$/, '');
}

function priceOf(raw: unknown): string | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? canonicalNumber(raw) : null;
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (text.toUpperCase() === 'N/A') return 'N/A';
  return /^-?\d+(\.\d+)?$/.test(text) ? canonicalNumber(Number(text)) : null;
}

function isBlankCell(cell: unknown): boolean {
  return String(cell ?? '').trim() === '';
}

function isTotalRow(row: unknown[]): boolean {
  return fold(row[0]).startsWith('tong cong');
}

/** Postgres không nhận ký tự NUL trong text; ô chữ giữ nguyên văn (kể cả khoảng trắng đầu/cuối). */
function textOf(raw: unknown): string {
  return String(raw ?? '').replaceAll('\u0000', '');
}

/** Ô giá không bắt buộc: rỗng → `null`, `N/A` giữ nguyên, còn lại phải là số. */
function optionalPrice(row: unknown[], index: number): string | null {
  const raw = row[index];
  if (isBlankCell(raw)) return null;
  const price = priceOf(raw);
  if (price === null) throw new NewsRowError(`giá không hợp lệ (cột ${columnLetter(index)})`);
  return price;
}

function parseNewsRow(group: NewsGroupKey, row: unknown[], position: number): NewsRowInput {
  const fields = NEWS_FIELDS[group];
  const at = (field: NewsField): number => fields.indexOf(field);
  // Kiểm bắt buộc trước theo thứ tự cột để lỗi báo đúng ô thiếu đầu tiên.
  for (const field of REQUIRED_FIELDS) {
    if (isBlankCell(row[at(field)])) throw new NewsRowError(`thiếu ${FIELD_LABELS[field]} (cột ${columnLetter(at(field))})`);
  }
  const dateIndex = at('updatedOn');
  const updatedOn = dateOf(row[dateIndex]);
  if (!updatedOn) throw new NewsRowError(`ngày cập nhật không hợp lệ (cột ${columnLetter(dateIndex)})`);
  const priceMain = optionalPrice(row, at('priceMain'));
  // Không thể xảy ra (đã kiểm bắt buộc ở trên); chỉ để thu hẹp kiểu mà không cần ép kiểu.
  if (priceMain === null) throw new NewsRowError(`thiếu ${FIELD_LABELS.priceMain} (cột ${columnLetter(at('priceMain'))})`);
  const priceSecondaryIndex = at('priceSecondary');
  return {
    position,
    updatedOn,
    provider: textOf(row[at('provider')]),
    model: textOf(row[at('model')]),
    kind: textOf(row[at('kind')]),
    priceMain,
    priceSecondary: priceSecondaryIndex < 0 ? null : optionalPrice(row, priceSecondaryIndex),
    costEstimate: optionalPrice(row, at('costEstimate')),
    offer: textOf(row[at('offer')]),
    note: textOf(row[at('note')]),
    source: textOf(row[at('source')]),
  };
}

/**
 * Parse các dòng dữ liệu (không gồm header). Dòng trống và dòng `Tổng cộng` bị bỏ, không tính vào
 * `totalRows`; dòng lỗi được ghi nhận, dòng khác vẫn đi tiếp (như R-15).
 */
export function parseNewsRows(group: NewsGroupKey, rows: unknown[][]): ParsedNews {
  const result: ParsedNews = { rows: [], rowErrors: [], totalRows: 0 };
  rows.forEach((row, index) => {
    if (row.every(isBlankCell) || isTotalRow(row)) return;
    result.totalRows += 1;
    // +2: dòng 1 là header, chỉ số mảng bắt đầu từ 0.
    const position = index + 2;
    try {
      result.rows.push(parseNewsRow(group, row, position));
    } catch (error) {
      if (!(error instanceof NewsRowError)) throw error;
      result.rowErrors.push({ row: position, reason: error.message });
    }
  });
  return result;
}
