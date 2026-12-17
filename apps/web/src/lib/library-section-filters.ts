import {
  clearedQuery, DEFAULT_PAGE_SIZE, libraryQueryString, librarySection, parseLibraryQuery,
  type LibraryQuery, type LibrarySection,
} from './library-query';
import { LIBRARY_PATH, type ListPath } from './library-paths';

/** `homePath` chỉ áp cho mục không cờ (Home hoặc Thư viện); ba danh sách có cờ chỉ mở trong Thư viện. */
const sectionPath = (section: LibrarySection, homePath: ListPath) => (section === 'home' ? homePath : LIBRARY_PATH);

const storageKey = (section: LibrarySection) => `aih.libraryFilters.${section}`;

export function libraryFiltersQueryString(query: LibraryQuery): string {
  return libraryQueryString({ ...query, sort: 'newest', status: undefined }, { includePage: false });
}

/** Chỉ nhớ từ khóa, khoảng ngày và các điều kiện lọc cho mục hiện tại. */
export function rememberLibraryFilters(query: LibraryQuery, allowEmpty: boolean): void {
  const section = librarySection(query);
  const stored = libraryFiltersQueryString(query);
  const defaults = libraryFiltersQueryString(clearedQuery(query));
  if (stored === defaults && !allowEmpty) return;
  try {
    window.sessionStorage.setItem(storageKey(section), stored);
  } catch {
    // Điều hướng vẫn hoạt động nếu trình duyệt chặn lưu trữ.
  }
}

/** Chỉ điều hướng chủ động mới đọc bộ lọc đã nhớ. URL đích vẫn là nguồn cho lịch sử và deep link. */
export function librarySectionHref(section: LibrarySection, homePath: ListPath = LIBRARY_PATH): string {
  const path = sectionPath(section, homePath);
  const filters = readLibraryFilters(section);
  if (filters) return `${path}${libraryFiltersQueryString(filters)}`;
  const defaults: LibraryQuery = { search: '', sort: 'newest', page: 1, pageSize: DEFAULT_PAGE_SIZE };
  if (section !== 'home') defaults[section] = '1';
  return `${path}${libraryQueryString(defaults)}`;
}

/** Bấm lại mục hiện tại chỉ điều hướng khi bộ lọc đã nhớ khác điều kiện đang mở. */
export function restoreActiveLibraryFilters(
  section: LibrarySection, current: LibraryQuery, homePath: ListPath = LIBRARY_PATH,
): string | undefined {
  const filters = readLibraryFilters(section);
  if (!filters || libraryFiltersQueryString(filters) === libraryFiltersQueryString(current)) return;
  const { sort, status, pageSize } = current;
  return `${sectionPath(section, homePath)}${libraryQueryString({ ...filters, sort, status, pageSize, page: 1 })}`;
}

function readLibraryFilters(section: LibrarySection): LibraryQuery | undefined {
  try {
    const stored = window.sessionStorage.getItem(storageKey(section));
    if (stored === null) return;
    const filters = parseLibraryQuery(Object.fromEntries(new URLSearchParams(stored)));
    if (librarySection(filters) === section) return filters;
  } catch {
    // Đọc thất bại cũng mở mục đúng với bộ lọc mặc định.
  }
}
