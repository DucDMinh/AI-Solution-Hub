import { calendarDate, normalizeDateRange } from './library-dates';
export { normalizeDateRange, todayInVietnam } from './library-dates';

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
/** Tab trang chủ (CR-050): `new` là mặc định, `archive` là Lưu trữ. */
export const TAB_VALUES = ['new', 'archive'] as const;
export type LibraryTab = (typeof TAB_VALUES)[number];
export const HOME_COUNT_STATUS = TAB_VALUES.join(',');
/** Bộ lọc hiện thành pill và chip; `status` là tab, không phải bộ lọc nên không có pill hay chip (CR-050). */
export const PILL_FILTER_KEYS = FILTER_KEYS.filter(
  (key): key is Exclude<FilterKey, 'status'> => key !== 'status',
);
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
  status: TAB_VALUES,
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

/** `archive`, `archive,archive`… là Lưu trữ; rỗng, giá trị lạ và `new,archive` không phải. */
function isArchiveParam(raw: string | string[] | undefined): boolean {
  return typeof raw === 'string' && raw.split(',').every((item) => item === 'archive');
}

export function parseLibraryQuery(params: Record<string, string | string[] | undefined>): LibraryQuery {
  const sort = SORT_OPTIONS.find((option) => option.value === params.sort)?.value ?? 'newest';
  const query: LibraryQuery = {
    search: typeof params.search === 'string' ? params.search : '',
    sort,
    page: pageNumber(params.page),
    pageSize: pageSizeNumber(params.pageSize),
  };
  for (const key of PILL_FILTER_KEYS) {
    const raw = params[key];
    const value = typeof raw === 'string' ? filterValue(key, raw) : undefined;
    if (value) query[key] = value;
  }
  // Tab: chỉ `archive` (lặp được) là Lưu trữ; giá trị lạ hoặc `new,archive` đều rơi về Mới (CR-050).
  if (isArchiveParam(params.status)) query.status = 'archive';
  // Chuẩn hoá khoảng ngày (CR-033): deep link có ngày tương lai hoặc khoảng ngược bị bỏ trước khi dùng.
  const { updatedFrom, updatedTo } = normalizeDateRange(
    calendarDate(params.updatedFrom),
    calendarDate(params.updatedTo),
  );
  if (updatedFrom) query.updatedFrom = updatedFrom;
  if (updatedTo) query.updatedTo = updatedTo;
  return canonicalTabQuery(query);
}

/**
 * Tab chỉ có nghĩa trên trang chủ và chỉ `archive` được giữ trong state: `new` là mặc định nên không cần,
 * và khi đã sang Đã đọc/Đã thích/Danh sách rút gọn thì tab bị bỏ để quay lại trang chủ mở tab Mới (CR-050).
 */
export function canonicalTabQuery(query: LibraryQuery): LibraryQuery {
  const next: LibraryQuery = { ...query };
  if (next.status !== 'archive' || !isHomeQuery(next)) delete next.status;
  return next;
}

/** Tab đang mở của trang chủ; thiếu hoặc giá trị khác đều là Mới. */
export function homeTab(query: Pick<LibraryQuery, 'status'>): LibraryTab {
  return query.status === 'archive' ? 'archive' : 'new';
}

/** Tab từ tham số `status` của URL Chi tiết: chỉ `new` hoặc `archive` đơn, còn lại coi như không có tab. */
export function tabFromUrl(raw: string | string[] | undefined): LibraryTab | undefined {
  return raw === 'new' || raw === 'archive' ? raw : undefined;
}

function filterParams(query: LibraryQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search.trim()) params.set('search', query.search.trim());
  if (query.sort !== 'newest') params.set('sort', query.sort);
  for (const key of PILL_FILTER_KEYS) {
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
  // Tab Mới là mặc định nên không ghi; chỉ Lưu trữ lên URL (CR-050).
  if (query.status === 'archive' && isHomeQuery(query)) params.set('status', 'archive');
  if (options.includePage !== false) {
    if (query.page > 1) params.set('page', String(query.page));
    if (query.pageSize !== DEFAULT_PAGE_SIZE) params.set('pageSize', String(query.pageSize));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/**
 * Ngữ cảnh Chi tiết: trên trang chủ ghi rõ `status=<tab>` kể cả `new` để Bài trước/Bài tiếp nằm trong tab
 * (CR-050). Màn gộp, và Chi tiết mở trực tiếp không có tab (`tab` undefined), không ghi `status`.
 */
export function detailContextQueryString(query: LibraryQuery, tab: LibraryTab | undefined): string {
  const base = libraryQueryString(query, { includePage: false });
  if (!tab || !isHomeQuery(query)) return base;
  const params = new URLSearchParams(base);
  params.set('status', tab);
  return `?${params.toString()}`;
}

/** Query cho `GET /api/solutions` (không có `?`); luôn mang trang hiện tại + `pageSize` của query. */
export function solutionsApiQueryString(query: LibraryQuery): string {
  const params = filterParams(query);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  setApiBooleanFilters(params, query);
  // Trang chủ luôn gửi tab, kể cả Mới, để danh sách và phân trang nằm trong đúng một tab (CR-050).
  if (isHomeQuery(query)) {
    params.set('status', homeTab(query));
    params.set('home', '1');
  }
  return params.toString();
}

/** Trang chủ là màn không chọn Đã đọc, Đã thích hay Danh sách rút gọn; chỉ trang chủ có tab (CR-050). */
function isHomeQuery(query: ReadContext): boolean {
  return libraryReadScope(query) === 'false';
}

type ReadContext = Pick<LibraryQuery, 'read' | 'liked' | 'shortlisted'>;
export type LibrarySection = 'home' | (typeof BOOLEAN_FILTER_KEYS)[number];

/** Liên kết cũ có thể chứa nhiều cờ. Thứ tự này khớp với mục đang chọn ở sidebar. */
export function librarySection(query: ReadContext): LibrarySection {
  if (query.read === '1') return 'read';
  if (query.liked === '1') return 'liked';
  if (query.shortlisted === '1') return 'shortlisted';
  return 'home';
}

/** Điều kiện nền để đếm lựa chọn lọc cho từng mục (CR-055). */
export function libraryFacetParams(section: LibrarySection): string {
  if (section === 'home') return `read=false&status=${encodeURIComponent(HOME_COUNT_STATUS)}&home=1`;
  return `${section}=true`;
}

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
  const context = Object.fromEntries(params);
  setApiBooleanFilters(params, context);
  if (isHomeQuery(context) && (context.status === 'new' || context.status === 'archive')) params.set('home', '1');
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Bỏ mọi điều kiện lọc, tìm kiếm và khoảng ngày, giữ cách sắp xếp, số bài/trang và tab; về trang 1. */
export function clearedQuery(query: LibraryQuery): LibraryQuery {
  const { sort, pageSize, status } = query;
  const section = librarySection(query);
  const cleared: LibraryQuery = { search: '', sort, page: 1, pageSize, ...(status ? { status } : {}) };
  if (section !== 'home') cleared[section] = '1';
  return cleared;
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
