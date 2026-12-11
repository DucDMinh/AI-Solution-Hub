export const SORT_OPTIONS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'oldest', label: 'Cũ nhất' },
  { value: 'feasible_first', label: 'Khả thi trước' },
] as const;

export type Sort = (typeof SORT_OPTIONS)[number]['value'];
export type LibraryView = 'grid' | 'list';

export const BOOLEAN_FILTER_KEYS = ['shortlisted', 'liked', 'read'] as const;
const BOOLEAN_FILTERS: ReadonlySet<string> = new Set(BOOLEAN_FILTER_KEYS);
const BOOLEAN_FILTER_VALUES = ['1', 'true'] as const;

export const FILTER_KEYS = ['domain', 'techType', 'scaleTier', 'status', 'feasibility', 'tags', ...BOOLEAN_FILTER_KEYS] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
/** Các nhóm đa giá trị dùng dấu phẩy. Nhóm tags khớp tất cả, các nhóm đa giá trị khác dùng OR. */
export type LibraryFilters = Partial<Record<FilterKey, string>>;

/** Số bài mỗi trang mặc định của Library (CR-029). */
export const DEFAULT_PAGE_SIZE = 10;
/** Các giá trị người dùng được chọn cho số bài mỗi trang (CR-029, CR-042). */
export const PAGE_SIZE_OPTIONS: readonly number[] = [5, 10, 15, 20, 25, 30];

export interface LibraryQuery extends LibraryFilters {
  search: string;
  sort: Sort;
  /** Trang đang xem, ≥ 1 (sai giá trị → 1; vượt tổng trang → màn hình tự clamp). */
  page: number;
  /** Số bài mỗi trang (một trong PAGE_SIZE_OPTIONS); URL thắng giá trị đã nhớ trong localStorage. */
  pageSize: number;
  /** Khoảng ngày cập nhật `YYYY-MM-DD` (ngày lịch giờ VN); giá trị rác bị bỏ trước khi gửi API. */
  updatedFrom?: string;
  updatedTo?: string;
}

export function selectedFilterValues(query: LibraryQuery, key: FilterKey): string[] {
  return query[key]?.split(',').filter(Boolean) ?? [];
}

export function toggleLibraryTag(query: LibraryQuery, slug: string): LibraryQuery {
  const selected = new Set(selectedFilterValues(query, 'tags'));
  if (!selected.delete(slug)) selected.add(slug);
  return { ...query, tags: [...selected].join(',') || undefined };
}

/**
 * Giá trị hợp lệ của filter enum; giá trị lạ trên URL bị bỏ (từng phần tử) để API không trả 400.
 * Các cờ nhận `1` hoặc `true` và chuẩn hoá thành `1` trên URL.
 */
export const FILTER_VALUES: Partial<Record<FilterKey, readonly string[]>> = {
  techType: ['hybrid', 'software'],
  scaleTier: ['small', 'medium', 'large'],
  status: ['new', 'archive'],
  feasibility: ['feasible', 'pending', 'not_feasible'],
  shortlisted: BOOLEAN_FILTER_VALUES,
  liked: BOOLEAN_FILTER_VALUES,
  read: BOOLEAN_FILTER_VALUES,
};

/** Chuẩn hoá một tham số filter của URL; `undefined` khi không còn giá trị hợp lệ nào. */
function filterValue(key: FilterKey, raw: string): string | undefined {
  const allowed = FILTER_VALUES[key];
  if (!allowed) return raw || undefined;
  if (BOOLEAN_FILTERS.has(key)) return allowed.includes(raw) ? '1' : undefined;
  const kept = new Set(raw.split(',').filter((item) => allowed.includes(item)));
  return [...kept].join(',') || undefined;
}

/** `YYYY-MM-DD` đúng ngày lịch thật (30/02 → bỏ) — API trả 400 nên web loại trước khi gửi. */
function calendarDate(raw: string | string[] | undefined): string | undefined {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const [year, month, day] = raw.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal ? raw : undefined;
}

/** Định dạng ngày lịch `Asia/Ho_Chi_Minh`; tạo một lần vì `new Intl.DateTimeFormat` tốn kém. */
const VIETNAM_DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Hôm nay theo ngày lịch giờ Việt Nam → `YYYY-MM-DD` (CR-033).
 * Dùng `formatToParts` thay vì cắt `toISOString()` vì mốc UTC có thể lệch ngày so với VN.
 */
export function todayInVietnam(now: Date = new Date()): string {
  const parts = VIETNAM_DATE_FORMAT.formatToParts(now);
  const value = (type: 'year' | 'month' | 'day') => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

/**
 * Chuẩn hoá khoảng ngày (CR-033): bỏ đầu ở tương lai so với `today`;
 * khi còn cả hai mà `from` sau `to` thì bỏ `to`, giữ `from`. Trả object chỉ có key còn giá trị.
 */
export function normalizeDateRange(
  from?: string,
  to?: string,
  today: string = todayInVietnam(),
): { updatedFrom?: string; updatedTo?: string } {
  const keptFrom = from && from <= today ? from : undefined;
  const keptTo = to && to <= today ? to : undefined;
  if (keptFrom && keptTo && keptFrom > keptTo) return { updatedFrom: keptFrom };
  const range: { updatedFrom?: string; updatedTo?: string } = {};
  if (keptFrom) range.updatedFrom = keptFrom;
  if (keptTo) range.updatedTo = keptTo;
  return range;
}

/** `page` không hợp lệ (rỗng, 0, âm, chữ, phẩy) → trang 1; vượt tổng trang do màn hình clamp. */
function pageNumber(raw: string | string[] | undefined): number {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

const PAGE_SIZE_KEY = 'aih.libraryPageSize';

/** Số bài/trang đã nhớ; giá trị ngoài PAGE_SIZE_OPTIONS (hoặc storage bị chặn) → mặc định. */
export function readStoredPageSize(): number {
  try {
    const raw = window.localStorage.getItem(PAGE_SIZE_KEY);
    const stored = raw !== null && /^\d+$/.test(raw) ? Number(raw) : NaN;
    return PAGE_SIZE_OPTIONS.includes(stored) ? stored : DEFAULT_PAGE_SIZE;
  } catch {
    return DEFAULT_PAGE_SIZE; // storage bị chặn: dùng mặc định
  }
}

/** Ghi lựa chọn số bài/trang; chỉ lưu giá trị hợp lệ (CR-029). */
export function writePageSize(pageSize: number): void {
  if (!PAGE_SIZE_OPTIONS.includes(pageSize)) return;
  try {
    window.localStorage.setItem(PAGE_SIZE_KEY, String(pageSize));
  } catch {
    // storage bị chặn: preference chỉ sống trong phiên trang
  }
}

/** `pageSize` URL hợp lệ (trong PAGE_SIZE_OPTIONS) thắng; URL sai/rỗng/ngoài danh sách → mặc định. Hàm thuần, không đọc storage (SSR-safe). */
function pageSizeNumber(raw: string | string[] | undefined): number {
  if (typeof raw === 'string' && /^\d+$/.test(raw)) {
    const size = Number(raw);
    if (PAGE_SIZE_OPTIONS.includes(size)) return size;
  }
  return DEFAULT_PAGE_SIZE;
}

export function parseLibraryQuery(params: Record<string, string | string[] | undefined>): LibraryQuery {
  const sort = SORT_OPTIONS.find((option) => option.value === params.sort)?.value ?? 'newest';
  const query: LibraryQuery = {
    search: typeof params.search === 'string' ? params.search : '',
    sort,
    page: pageNumber(params.page),
    pageSize: pageSizeNumber(params.pageSize),
  };
  for (const key of FILTER_KEYS) {
    const raw = params[key];
    const value = typeof raw === 'string' ? filterValue(key, raw) : undefined;
    if (value) query[key] = value;
  }
  // Chuẩn hoá khoảng ngày (CR-033): deep link có ngày tương lai hoặc khoảng ngược bị bỏ trước khi dùng.
  const { updatedFrom, updatedTo } = normalizeDateRange(
    calendarDate(params.updatedFrom),
    calendarDate(params.updatedTo),
  );
  if (updatedFrom) query.updatedFrom = updatedFrom;
  if (updatedTo) query.updatedTo = updatedTo;
  return query;
}

function filterParams(query: LibraryQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search.trim()) params.set('search', query.search.trim());
  if (query.sort !== 'newest') params.set('sort', query.sort);
  for (const key of FILTER_KEYS) {
    const value = query[key];
    if (value) params.set(key, BOOLEAN_FILTERS.has(key) ? '1' : value);
  }
  // Kiểm lại ngày: query dựng tay (test, link cũ) cũng không gửi ngày rác/khoảng sai đi API (CR-033).
  const { updatedFrom, updatedTo } = normalizeDateRange(
    calendarDate(query.updatedFrom),
    calendarDate(query.updatedTo),
  );
  if (updatedFrom) params.set('updatedFrom', updatedFrom);
  if (updatedTo) params.set('updatedTo', updatedTo);
  return params;
}

/**
 * Query string (có `?`) giữ ngữ cảnh search + sort + filter + khoảng ngày + số bài/trang;
 * rỗng khi là mặc định (`page=1`, `pageSize=10`).
 * `includePage: false` cho link Chi tiết/bài trước/bài tiếp: bỏ cả `page` lẫn `pageSize`,
 * quay lại Thư viện luôn về trang 1 (CR-021/CR-029).
 */
export function libraryQueryString(query: LibraryQuery, options: { includePage?: boolean } = {}): string {
  const params = filterParams(query);
  if (options.includePage !== false) {
    if (query.page > 1) params.set('page', String(query.page));
    if (query.pageSize !== DEFAULT_PAGE_SIZE) params.set('pageSize', String(query.pageSize));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Query cho `GET /api/solutions` (không có `?`); luôn mang trang hiện tại + `pageSize` của query. */
export function solutionsApiQueryString(query: LibraryQuery): string {
  const params = filterParams(query);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  setApiBooleanFilters(params, query);
  return params.toString();
}

type ReadContext = Pick<LibraryQuery, 'read' | 'liked' | 'shortlisted'>;
export type ReadScope = 'true' | 'false' | undefined;

/** Đã đọc chọn bài đã đọc; Đã thích và Shortlist xem mọi bài; trang chủ chỉ xem bài chưa đọc. */
export function libraryReadScope(query: ReadContext): ReadScope {
  if (query.read && filterValue('read', query.read)) return 'true';
  if (query.liked && filterValue('liked', query.liked)) return undefined;
  if (query.shortlisted && filterValue('shortlisted', query.shortlisted)) return undefined;
  return 'false';
}

function setApiBooleanFilters(params: URLSearchParams, query: ReadContext) {
  for (const key of BOOLEAN_FILTER_KEYS) {
    if (params.get(key) === '1') params.set(key, 'true');
  }
  const scope = libraryReadScope(query);
  if (scope === undefined) params.delete('read');
  else params.set('read', scope);
}

/** Query của Chi tiết giữ bộ lọc URL, đổi cờ sang định dạng API. */
export function detailApiQueryString(query: string): string {
  const params = new URLSearchParams(query);
  setApiBooleanFilters(params, Object.fromEntries(params));
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Bỏ mọi điều kiện lọc, tìm kiếm và khoảng ngày, giữ cách sắp xếp và số bài/trang; về trang 1. */
export function clearedQuery({ sort, pageSize }: LibraryQuery): LibraryQuery {
  return { search: '', sort, page: 1, pageSize };
}

const VIEW_KEY = 'aih.libraryView';

export function readView(): LibraryView {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid'; // storage bị chặn: dùng mặc định
  }
}

export function writeView(view: LibraryView): void {
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // storage bị chặn: preference chỉ sống trong phiên trang
  }
}
