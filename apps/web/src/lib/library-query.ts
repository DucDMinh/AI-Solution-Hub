export const SORT_OPTIONS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'oldest', label: 'Cũ nhất' },
  { value: 'feasible_first', label: 'Khả thi trước' },
] as const;

export type Sort = (typeof SORT_OPTIONS)[number]['value'];
export type LibraryView = 'grid' | 'list';

export const FILTER_KEYS = ['domain', 'techType', 'scaleTier', 'status', 'feasibility', 'tags', 'shortlisted'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
/** Mọi filter trừ `shortlisted` nhận nhiều giá trị phân tách dấu phẩy (OR trong cùng nhóm). */
export type LibraryFilters = Partial<Record<FilterKey, string>>;

export interface LibraryQuery extends LibraryFilters {
  search: string;
  sort: Sort;
}

export type CardFilterKey = 'domain' | 'techType' | 'status' | 'feasibility';

export function selectedFilterValues(query: LibraryQuery, key: FilterKey): string[] {
  return query[key]?.split(',').filter(Boolean) ?? [];
}

export function toggleCardFilter(query: LibraryQuery, key: CardFilterKey, value: string): LibraryQuery {
  const selected = new Set(selectedFilterValues(query, key));
  if (!selected.delete(value)) selected.add(value);
  return { ...query, [key]: [...selected].join(',') || undefined };
}

/**
 * Giá trị hợp lệ của filter enum; giá trị lạ trên URL bị bỏ (từng phần tử) để API không trả 400.
 * `shortlisted` nhận `1` (URL canonical, spec 1.0.3) và `true` (link cũ) — luôn chuẩn hoá về `1`.
 */
export const FILTER_VALUES: Partial<Record<FilterKey, readonly string[]>> = {
  techType: ['hybrid', 'software'],
  scaleTier: ['small', 'medium', 'large'],
  status: ['new', 'archive'],
  feasibility: ['feasible', 'pending', 'not_feasible'],
  shortlisted: ['1', 'true'],
};

/** Chuẩn hoá một tham số filter của URL; `undefined` khi không còn giá trị hợp lệ nào. */
function filterValue(key: FilterKey, raw: string): string | undefined {
  const allowed = FILTER_VALUES[key];
  if (!allowed) return raw || undefined;
  if (key === 'shortlisted') return allowed.includes(raw) ? '1' : undefined;
  const kept = new Set(raw.split(',').filter((item) => allowed.includes(item)));
  return [...kept].join(',') || undefined;
}

export function parseLibraryQuery(params: Record<string, string | string[] | undefined>): LibraryQuery {
  const sort = SORT_OPTIONS.find((option) => option.value === params.sort)?.value ?? 'newest';
  const query: LibraryQuery = { search: typeof params.search === 'string' ? params.search : '', sort };
  for (const key of FILTER_KEYS) {
    const raw = params[key];
    const value = typeof raw === 'string' ? filterValue(key, raw) : undefined;
    if (value) query[key] = value;
  }
  return query;
}

function filterParams(query: LibraryQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search.trim()) params.set('search', query.search.trim());
  if (query.sort !== 'newest') params.set('sort', query.sort);
  for (const key of FILTER_KEYS) {
    const value = query[key];
    // URL dùng `shortlisted=1`; API dùng `shortlisted=true` (xem `solutionsApiQueryString`).
    if (value) params.set(key, key === 'shortlisted' ? '1' : value);
  }
  return params;
}

/** Query string (có `?`) giữ ngữ cảnh search + sort + filter; rỗng khi là mặc định. */
export function libraryQueryString(query: LibraryQuery): string {
  const text = filterParams(query).toString();
  return text ? `?${text}` : '';
}

/** Query cho `GET /api/solutions` (không có `?`); backend chỉ nhận `shortlisted=true|false`. */
export function solutionsApiQueryString(query: LibraryQuery): string {
  const params = filterParams(query);
  if (params.has('shortlisted')) params.set('shortlisted', 'true');
  return params.toString();
}

/** Bỏ mọi điều kiện lọc và tìm kiếm, giữ cách sắp xếp. */
export function clearedQuery({ sort }: LibraryQuery): LibraryQuery {
  return { search: '', sort };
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
