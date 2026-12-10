import { isValidSlug, normalizeSlug } from '../slug.ts';
import { parseVietnamTimestamp } from '../time/tz.ts';

/**
 * 21 cột A–U của tab `Solutions`, đúng thứ tự R-09 (CR-013).
 * Cột V/W (`statusUpdatedAt`/`statusUpdatedBy`) ngoài range: không đọc, không validate;
 * dòng/header cũ còn 23 ô vẫn hoạt động vì chỉ 21 chỉ số đầu được dùng.
 */
export const SHEET_COLUMNS = [
  'id', 'title', 'domain', 'techType', 'status', 'addedDate', 'deployYear', 'location', 'summary',
  'hardware', 'software', 'reason', 'impact', 'metrics', 'sources', 'operationDetails', 'imageUrl',
  'videoUrl', 'tags', 'scaleTier', 'updatedAt',
] as const;

type Column = (typeof SHEET_COLUMNS)[number];
type Cells = Record<Column, string>;

export interface SheetTagDefinition {
  group_key: string;
  slug: string;
  display_label: string;
  aliases: unknown;
}

export interface SheetSolution {
  id: string;
  title: string;
  domain: string;
  techType: 'hybrid' | 'software';
  status: 'new' | 'archive';
  addedDate: string;
  deployYear: string | null;
  location: string;
  summary: string;
  hardware: string | null;
  software: string;
  reason: string;
  impact: string;
  metricsRaw: string;
  metrics: string[];
  sources: Array<{ name: string; url: string }>;
  operationDetails: string;
  images: string[];
  videos: string[];
  tags: string[];
  scaleTier: 'small' | 'medium' | 'large' | null;
  sheetUpdatedAt: Date;
}

export interface SheetRowError {
  row: number;
  reason: string;
}

export interface ParsedSheet {
  solutions: SheetSolution[];
  rowErrors: SheetRowError[];
  newDomains: Array<{ slug: string; displayLabel: string }>;
  totalRows: number;
}

const DOMAIN_MAX = 64;
const COLUMN_GROUPS = new Set(['domain', 'tech_type', 'scale_tier']);
const DESCRIPTIVE_COLUMNS = new Set<Column>([
  'title', 'deployYear', 'location', 'summary', 'hardware', 'software',
  'reason', 'impact', 'operationDetails', 'metrics',
]);

class RowError extends Error {}

/** Slug không dấu cho giá trị tiếng Việt; `đ` không tách được bằng NFD nên thay riêng. */
export function slugifyVietnamese(value: string, maxLength: number): string {
  const ascii = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd');
  return normalizeSlug(ascii).slice(0, maxLength).replace(/-+$/, '');
}

function key(value: string): string {
  return value.trim().normalize('NFC').toLowerCase();
}

/** Bảng tra slug / display_label / alias → slug chuẩn. Definition đứng trước được ưu tiên. */
function lookupOf(definitions: SheetTagDefinition[]): Map<string, string> {
  const lookup = new Map<string, string>();
  const add = (name: string, slug: string): void => {
    if (!lookup.has(key(name))) lookup.set(key(name), slug);
  };
  for (const tag of definitions) add(tag.slug, tag.slug);
  for (const tag of definitions) {
    const aliases = Array.isArray(tag.aliases) ? tag.aliases.filter((item) => typeof item === 'string') : [];
    for (const name of [tag.display_label, ...aliases]) add(name, tag.slug);
  }
  return lookup;
}

function required(cells: Cells, column: Column, maxLength?: number): string {
  const value = cells[column];
  if (!value.trim()) throw new RowError(`thiếu ${column}`);
  if (maxLength && value.length > maxLength) throw new RowError(`${column} dài quá ${maxLength} ký tự`);
  return value;
}

function oneOf<T extends string>(value: string, allowed: readonly T[], column: Column): T {
  const found = allowed.find((item) => item === value.toLowerCase());
  if (!found) throw new RowError(`${column} phải là ${allowed.join('|')}`);
  return found;
}

function isCalendarDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Không offset = giờ Asia/Ho_Chi_Minh. Kiểm định dạng chặt vì parser nền chấp nhận cả chuỗi lạ. */
function timestamp(value: string, column: Column): Date {
  // Giờ/phút/giây 1–2 chữ số (Sheets hiển thị "8:28" không zero-pad) nhưng vẫn chặn range.
  const match = /^(\d{4}-\d{2}-\d{2})[ T]([01]?\d|2[0-3]):([0-5]?\d)(:([0-5]?\d)((\.\d+)?(Z|[+-]\d{2}:\d{2}))?|Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!match || !isCalendarDate(match[1] as string)) throw new RowError(`${column} sai định dạng thời gian`);
  const parsed = parseVietnamTimestamp(value);
  if (Number.isNaN(parsed.getTime())) throw new RowError(`${column} sai định dạng thời gian`);
  return parsed;
}

/** Literal lỗi công thức Google Sheets — ô lỗi trả đúng chuỗi này khi đọc FORMATTED_VALUE. */
export const SHEET_ERROR_LITERALS = [
  '#ERROR!', '#DIV/0!', '#N/A', '#NAME?', '#NULL!', '#NUM!', '#REF!', '#VALUE!', '#SPILL!', '#CALC!',
] as const;

/**
 * Chỉ lọc khi cả giá trị (sau trim) đúng bằng một literal lỗi, không phân biệt hoa/thường ở chữ.
 * Dùng so khớp chính xác thay vì `includes` để không cắt chuỗi hợp lệ như `#ERROR! rate 5%`.
 */
export function isSheetErrorLiteral(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return SHEET_ERROR_LITERALS.some((literal) => literal.toLowerCase() === normalized);
}

function list(value: string): string[] {
  return value.split('|').map((item) => item.trim()).filter((item) => Boolean(item) && !isSheetErrorLiteral(item));
}

function httpUrl(value: string, column: Column): string {
  if (!/^https?:\/\/\S+$/i.test(value)) throw new RowError(`${column} có URL không hợp lệ`);
  return value;
}

function sourceList(value: string): SheetSolution['sources'] {
  return value.split('||').map((item) => item.trim()).filter(Boolean).map((item) => {
    const separator = item.indexOf('::');
    const name = item.slice(0, separator).trim();
    if (separator < 0 || !name) throw new RowError('sources phải theo dạng Tên::URL');
    return { name, url: httpUrl(item.slice(separator + 2).trim(), 'sources') };
  });
}

function tagSlugs(value: string, lookup: Map<string, string>): string[] {
  const slugs = list(value).map((raw) => {
    const slug = slugifyVietnamese(raw, 120);
    return lookup.get(key(raw)) ?? lookup.get(slug) ?? slug;
  });
  return [...new Set(slugs.filter(Boolean))];
}

function domainSlug(raw: string, lookup: Map<string, string>): { slug: string; isNew: boolean } {
  const direct = lookup.get(key(raw));
  if (direct) return { slug: direct, isNew: false };
  const slug = slugifyVietnamese(raw, DOMAIN_MAX);
  if (!slug) throw new RowError('domain không tạo được mã slug');
  const known = lookup.get(slug);
  return known ? { slug: known, isNew: false } : { slug, isNew: true };
}

function parseRow(cells: Cells, tags: Map<string, string>): Omit<SheetSolution, 'domain'> {
  const id = required(cells, 'id', 120);
  if (!isValidSlug(id)) throw new RowError('id phải là slug không dấu (a-z, 0-9, dấu -)');
  const techType = oneOf(required(cells, 'techType'), ['hybrid', 'software'] as const, 'techType');
  const addedDate = required(cells, 'addedDate');
  if (!isCalendarDate(addedDate)) throw new RowError('addedDate phải là YYYY-MM-DD');
  return {
    id,
    title: required(cells, 'title'),
    techType,
    status: oneOf(required(cells, 'status'), ['new', 'archive'] as const, 'status'),
    addedDate,
    deployYear: cells.deployYear || null,
    location: required(cells, 'location'),
    summary: required(cells, 'summary'),
    hardware: techType === 'hybrid' ? required(cells, 'hardware') : cells.hardware || null,
    software: required(cells, 'software'),
    reason: required(cells, 'reason'),
    impact: required(cells, 'impact'),
    metricsRaw: cells.metrics,
    metrics: list(cells.metrics),
    sources: sourceList(cells.sources),
    operationDetails: required(cells, 'operationDetails'),
    images: list(cells.imageUrl).map((url) => httpUrl(url, 'imageUrl')),
    videos: list(cells.videoUrl).map((url) => httpUrl(url, 'videoUrl')),
    tags: tagSlugs(cells.tags, tags),
    scaleTier: cells.scaleTier ? oneOf(cells.scaleTier, ['small', 'medium', 'large'] as const, 'scaleTier') : null,
    sheetUpdatedAt: timestamp(required(cells, 'updatedAt'), 'updatedAt'),
  };
}

/** Sheets API bỏ các ô rỗng ở cuối dòng nên đọc theo chỉ số và coi ô thiếu là rỗng. */
function cellsOf(row: unknown[]): Cells {
  return Object.fromEntries(
    SHEET_COLUMNS.map((column, index) => {
      // Postgres không nhận ký tự NUL trong text.
      const value = String(row[index] ?? '').replaceAll('\u0000', '');
      return [column, DESCRIPTIVE_COLUMNS.has(column) ? value : value.trim()];
    }),
  ) as Cells;
}

export function hasValidHeader(header: unknown[] | undefined): boolean {
  return SHEET_COLUMNS.every((column, index) => key(String(header?.[index] ?? '')) === column.toLowerCase());
}

/** Parse các dòng dữ liệu (không gồm header). Dòng lỗi được ghi nhận, dòng khác vẫn đi tiếp (R-15). */
export function parseSheetRows(rows: unknown[][], definitions: SheetTagDefinition[]): ParsedSheet {
  const domains = lookupOf(definitions.filter((tag) => tag.group_key === 'domain'));
  const free = definitions.filter((tag) => !COLUMN_GROUPS.has(tag.group_key));
  // Ưu tiên cả alias Sheet trước slug trùng tên thuộc các nhóm tự do khác.
  const tags = lookupOf(free.filter((tag) => tag.group_key !== 'device_tag' && tag.group_key !== 'custom_tag'));
  for (const [name, slug] of lookupOf(free.filter((tag) => tag.group_key === 'device_tag'))) tags.set(name, slug);
  const result: ParsedSheet = { solutions: [], rowErrors: [], newDomains: [], totalRows: 0 };
  const seenIds = new Set<string>();

  rows.forEach((row, index) => {
    const cells = cellsOf(row);
    if (Object.values(cells).every((value) => value.trim() === '')) return;
    result.totalRows += 1;
    try {
      const parsed = parseRow(cells, tags);
      if (seenIds.has(parsed.id)) throw new RowError(`id "${parsed.id}" bị trùng`);
      const rawDomain = required(cells, 'domain');
      const domain = domainSlug(rawDomain, domains);
      if (domain.isNew) {
        const displayLabel = rawDomain.slice(0, 255);
        result.newDomains.push({ slug: domain.slug, displayLabel });
        domains.set(domain.slug, domain.slug);
        domains.set(key(rawDomain), domain.slug);
      }
      seenIds.add(parsed.id);
      result.solutions.push({ ...parsed, domain: domain.slug });
    } catch (error) {
      if (!(error instanceof RowError)) throw error;
      // +2: dòng 1 là header, chỉ số mảng bắt đầu từ 0.
      result.rowErrors.push({ row: index + 2, reason: error.message });
    }
  });
  return result;
}
