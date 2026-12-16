import { SolutionFilterQuerySchema, type SolutionFilterQuery, type TagDefinitionDTO } from '@aih/contracts';
import { homeStatus } from './home-status.ts';

export interface RawSolutionRow {
  id: string;
  title: string;
  domain: string;
  tech_type: string;
  status: string;
  scrolled_at?: string | Date | null;
  added_date: string | Date;
  sheet_updated_at: string | Date | null;
  synced_at: string | Date | null;
  is_archived: boolean;
  feasibility: string | null;
  is_shortlisted: boolean;
  is_liked?: boolean;
  is_read?: boolean;
  read_at?: string | Date | null;
  scale_tier: string | null;
  internal_note: string | null;
  hardware: string | null;
  software: string;
  location: string;
  impact: string;
  tags_json: unknown;
  custom_tags: unknown;
  [key: string]: unknown;
}

export function parseListQuery(input: unknown): SolutionFilterQuery {
  const raw = (input ?? {}) as Record<string, unknown>;
  return SolutionFilterQuerySchema.parse({
    ...raw,
    domain: raw.domain,
    tags: raw.tags,
  });
}

export function stringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string');
  if (typeof value !== 'string' || value.trim() === '') return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return stringList(parsed);
  } catch {
    return value.split('|').map((v) => v.trim()).filter(Boolean);
  }
  return [value];
}

function list(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string');
  return typeof value === 'string' ? value.split(',').map((v) => v.trim()).filter(Boolean) : [];
}

function hasAny(source: string[], wanted: string[]): boolean {
  const sourceSet = new Set(source.map((v) => v.toLowerCase()));
  return wanted.some((v) => sourceSet.has(v.toLowerCase()));
}

function time(value: string | Date | null | undefined): number {
  if (!value) return 0;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

/** Đầu ngày `YYYY-MM-DD` theo giờ Việt Nam (UTC+7) → epoch ms. */
function vnDayStart(date: string): number {
  return Date.parse(`${date}T00:00:00+07:00`);
}

function nextCalendarDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

interface UpdatedDayRange {
  /** 00:00 ngày `updatedFrom` giờ VN, inclusive. */
  start: number;
  /** 00:00 sau ngày `updatedTo` giờ VN, exclusive — nên 23:59:59.999 của ngày `to` vẫn vào. */
  end: number;
}

/**
 * Khoảng ngày lịch giờ Việt Nam (UTC+7) trên `sheet_updated_at`.
 * Không có đầu nào → null (không lọc). Range ngược (`from` sau `to`) cho
 * `start > end` nên tập kết quả rỗng tự nhiên, không phải lỗi.
 */
function updatedDayRange(from: string | undefined, to: string | undefined): UpdatedDayRange | null {
  if (!from && !to) return null;
  return {
    start: from ? vnDayStart(from) : Number.NEGATIVE_INFINITY,
    end: to ? vnDayStart(nextCalendarDay(to)) : Number.POSITIVE_INFINITY,
  };
}

/** Bật lọc ngày thì bản ghi thiếu `sheet_updated_at` bị loại (CR-016). */
function withinUpdatedRange(value: string | Date | null, range: UpdatedDayRange): boolean {
  if (!value) return false;
  const at = time(value);
  return at >= range.start && at < range.end;
}

function idCompare(a: string, b: string): number {
  return a.localeCompare(b);
}

/**
 * Cột `feasibility` nullable và đồng bộ không ghi cột này; serializer hiển thị
 * NULL là `pending`, nên filter và sort phải quy đổi cùng một quy tắc.
 */
function effectiveFeasibility(value: string | null): 'feasible' | 'pending' | 'not_feasible' {
  return value === 'feasible' || value === 'not_feasible' ? value : 'pending';
}

const FEASIBILITY_RANK = { feasible: 0, pending: 1, not_feasible: 2 } as const;

function feasibilityRank(value: string | null): number {
  return FEASIBILITY_RANK[effectiveFeasibility(value)];
}

/** Không chọn gì là không lọc; nhiều giá trị trong một nhóm là OR. */
function matchesAny(wanted: readonly string[] | undefined, value: string | null): boolean {
  return !wanted || (value !== null && wanted.includes(value));
}

function baseCompare(a: RawSolutionRow, b: RawSolutionRow): number {
  const updated = time(b.sheet_updated_at) - time(a.sheet_updated_at);
  if (updated !== 0) return updated;
  const added = time(b.added_date) - time(a.added_date);
  if (added !== 0) return added;
  return idCompare(a.id, b.id);
}

function oldestCompare(a: RawSolutionRow, b: RawSolutionRow): number {
  const updated = time(a.sheet_updated_at) - time(b.sheet_updated_at);
  if (updated !== 0) return updated;
  const added = time(a.added_date) - time(b.added_date);
  if (added !== 0) return added;
  return idCompare(a.id, b.id);
}

function feasibleFirstCompare(a: RawSolutionRow, b: RawSolutionRow): number {
  return feasibilityRank(a.feasibility) - feasibilityRank(b.feasibility) || baseCompare(a, b);
}

/**
 * `read_at` NULL (chưa đọc, hoặc đọc trước migration 0010 không backfill) luôn xếp sau cả hai chiều.
 * Không dùng `time()` vì nó coi NULL là 0 và sẽ đẩy bài đó lên đầu khi sắp tăng dần.
 */
function readAtMillis(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const millis = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(millis) ? null : millis;
}

function readAtCompare(a: RawSolutionRow, b: RawSolutionRow, direction: 'newest' | 'oldest'): number {
  const aReadAt = readAtMillis(a.read_at);
  const bReadAt = readAtMillis(b.read_at);
  if (aReadAt === null && bReadAt === null) return 0;
  if (aReadAt === null) return 1;
  if (bReadAt === null) return -1;
  return direction === 'newest' ? bReadAt - aReadAt : aReadAt - bReadAt;
}

function readNewestCompare(a: RawSolutionRow, b: RawSolutionRow): number {
  return readAtCompare(a, b, 'newest') || baseCompare(a, b);
}

function readOldestCompare(a: RawSolutionRow, b: RawSolutionRow): number {
  return readAtCompare(a, b, 'oldest') || oldestCompare(a, b);
}

function readFeasibleFirstCompare(a: RawSolutionRow, b: RawSolutionRow): number {
  return feasibilityRank(a.feasibility) - feasibilityRank(b.feasibility)
    || readAtCompare(a, b, 'newest')
    || baseCompare(a, b);
}

/** Ngữ cảnh Đã đọc (read=true) sắp theo thời điểm đọc; `read` khác thì giữ thứ tự cũ (CR-061). */
function comparatorFor(
  sort: SolutionFilterQuery['sort'],
  readScope: boolean,
): (a: RawSolutionRow, b: RawSolutionRow) => number {
  if (readScope) {
    if (sort === 'oldest') return readOldestCompare;
    if (sort === 'feasible_first') return readFeasibleFirstCompare;
    return readNewestCompare;
  }
  if (sort === 'oldest') return oldestCompare;
  if (sort === 'feasible_first') return feasibleFirstCompare;
  return baseCompare;
}

type OwnedTagGroup = 'device_tag' | 'custom_tag';

export function tagLookupKey(name: string, group?: OwnedTagGroup): string {
  const key = name.trim().normalize('NFC').toLowerCase();
  return group ? `${group}\u0000${key}` : key;
}

type TagNames = Pick<TagDefinitionDTO, 'group_key' | 'slug' | 'display_label' | 'aliases'>;

export function solutionTagLabels(definitions: TagNames[]): Map<string, string[]> {
  const labels = new Map<string, string[]>();
  const namesByTag = definitions.map<{ group?: OwnedTagGroup; slug: string; names: string[] }>((tag) => ({
    group: tag.group_key === 'device_tag' || tag.group_key === 'custom_tag' ? tag.group_key : undefined,
    slug: tag.slug,
    names: [tag.slug, tag.display_label, ...stringList(tag.aliases)],
  }));
  for (const { group, slug, names } of namesByTag) labels.set(tagLookupKey(slug, group), names);
  for (const { group, names } of namesByTag) {
    for (const name of names) {
      const key = tagLookupKey(name, group);
      if (!labels.has(key)) labels.set(key, names);
    }
  }
  return labels;
}

export function tagSlugs(row: Pick<RawSolutionRow, 'tags_json' | 'custom_tags'>, tagLabels: Map<string, string[]>): string[] {
  const valuesFor = (raw: unknown, group: OwnedTagGroup) => stringList(raw).flatMap((tag) => [
    tag,
    ...(tagLabels.get(tagLookupKey(tag, group)) ?? tagLabels.get(tagLookupKey(tag)) ?? []),
  ]);
  return [...valuesFor(row.tags_json, 'device_tag'), ...valuesFor(row.custom_tags, 'custom_tag')];
}

export function filterAndSortSolutions<T extends RawSolutionRow>(
  rows: T[],
  query: SolutionFilterQuery,
  tagLabels: Map<string, string[]>,
): T[] {
  const domains = list(query.domain);
  const wantedTags = list(query.tags).map((tag) => tag.toLowerCase());
  const search = query.search?.trim().toLowerCase() ?? '';
  const updatedRange = updatedDayRange(query.updatedFrom, query.updatedTo);
  const filtered = rows.filter((row) => {
    if (row.is_archived) return false;
    if (updatedRange && !withinUpdatedRange(row.sheet_updated_at, updatedRange)) return false;
    if (domains.length > 0 && !hasAny([row.domain], domains)) return false;
    if (!matchesAny(query.techType, row.tech_type)) return false;
    if (!matchesAny(query.status, query.home === '1' ? homeStatus(row) : row.status)) return false;
    if (!matchesAny(query.feasibility, effectiveFeasibility(row.feasibility))) return false;
    if (!matchesAny(query.scaleTier, row.scale_tier)) return false;
    if (query.shortlisted !== undefined && row.is_shortlisted !== query.shortlisted) return false;
    if (query.liked !== undefined && (row.is_liked ?? false) !== query.liked) return false;
    if (query.read !== undefined && (row.is_read ?? false) !== query.read) return false;
    const tags = wantedTags.length > 0 || search
      ? tagSlugs(row, tagLabels).map((tag) => tag.toLowerCase())
      : [];
    if (wantedTags.length > 0) {
      const availableTags = new Set(tags);
      if (!wantedTags.every((tag) => availableTags.has(tag))) return false;
    }
    if (search) {
      const fields = [row.title, row.location, row.hardware ?? '', row.software, row.impact, row.internal_note ?? '']
        .join(' ')
        .toLowerCase();
      if (!fields.includes(search) && !tags.join(' ').includes(search)) return false;
    }
    return true;
  });

  // Một danh sách duy nhất theo sort đang chọn (CR-050): trạng thái không đẩy bài xuống cuối.
  return [...filtered].sort(comparatorFor(query.sort, query.read === true));
}

export function paginate<T>(items: T[], page: number, pageSize: number): { items: T[]; total: number; totalPages: number } {
  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total, totalPages };
}
