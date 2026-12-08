export const SORT_OPTIONS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'oldest', label: 'Cũ nhất' },
  { value: 'feasible_first', label: 'Khả thi trước' },
] as const;

export type Sort = (typeof SORT_OPTIONS)[number]['value'];
export type LibraryView = 'grid' | 'list';

export interface LibraryQuery {
  search: string;
  sort: Sort;
}

export function parseLibraryQuery(params: Record<string, string | string[] | undefined>): LibraryQuery {
  const sort = SORT_OPTIONS.find((option) => option.value === params.sort)?.value ?? 'newest';
  return { search: typeof params.search === 'string' ? params.search : '', sort };
}

/** Query string (có `?`) giữ ngữ cảnh search + sort; rỗng khi là mặc định. */
export function libraryQueryString({ search, sort }: LibraryQuery): string {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (sort !== 'newest') params.set('sort', sort);
  const text = params.toString();
  return text ? `?${text}` : '';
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
