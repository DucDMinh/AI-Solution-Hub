'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LIBRARY_PATH, LIST_PATH, type LibraryVariant, type ListPath } from '@/lib/library-paths';
import {
  canonicalTabQuery, DEFAULT_PAGE_SIZE, libraryQueryString, librarySection, PAGE_SIZE_OPTIONS, parseLibraryQuery,
  readStoredPageSize, readView, writePageSize, writeView, type LibraryQuery, type LibraryView,
} from '@/lib/library-query';
import { libraryFiltersQueryString, librarySectionHref, rememberLibraryFilters } from '@/lib/library-section-filters';

interface LibraryState {
  query: LibraryQuery;
  /** Người dùng đã tự đổi bộ lọc: được nhớ cả bộ lọc trống (CR-054). */
  allowEmpty: boolean;
}
type ApplyState = React.Dispatch<React.SetStateAction<LibraryState>>;

const queryFrom = (search: URLSearchParams) => parseLibraryQuery(Object.fromEntries(search));

// URL không có pageSize hợp lệ mới dùng lựa chọn đã nhớ. Chạy sau mount để server/client render
// giống nhau (tránh hydration mismatch); URL hợp lệ luôn thắng giá trị đã nhớ.
function useStoredPageSize(applyState: ApplyState) {
  React.useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('pageSize');
    const explicit = raw !== null && /^\d+$/.test(raw) && PAGE_SIZE_OPTIONS.includes(Number(raw));
    if (explicit) return;
    const stored = readStoredPageSize();
    if (stored !== DEFAULT_PAGE_SIZE) applyState((state) => (
      state.query.pageSize === stored ? state : { ...state, query: { ...state.query, pageSize: stored } }
    ));
  }, [applyState]);
}

/**
 * Đồng bộ hai chiều state ↔ URL, chỉ khi URL đang là của chính màn này (`ownPath`): bảng xem đầy đủ
 * (`/solutions/[id]`) phủ lên, hoặc đang chuyển sang màn kia, thì không ghi, không nhớ, không đọc lại.
 */
function useUrlSync({ query, allowEmpty }: LibraryState, applyState: ApplyState, routerSearch: string, ownPath: ListPath) {
  const lastRouterSearch = React.useRef(routerSearch);
  const lastBrowserUrl = React.useRef<string | null>(null);
  React.useEffect(() => {
    // Nếu cùng lượt render có URL mới từ router, đọc URL đích trước khi ghi query cũ.
    const { pathname, search } = window.location;
    if (pathname !== ownPath) return;
    const browserUrl = `${pathname}${search}`;
    if (lastRouterSearch.current !== routerSearch || (lastBrowserUrl.current && lastBrowserUrl.current !== browserUrl)) return;
    const next = `${pathname}${libraryQueryString(query)}`;
    // State `null` để router của Next đồng bộ URL (truyền history.state thì router bỏ qua).
    if (next !== browserUrl) window.history.replaceState(null, '', next);
    lastBrowserUrl.current = next;
    rememberLibraryFilters(query, allowEmpty);
  }, [query, allowEmpty, routerSearch, ownPath]);
  // Phải đứng sau effect ghi URL. Đọc window.location vì `params` có thể trễ hơn phím đang gõ.
  React.useEffect(() => {
    if (lastRouterSearch.current === routerSearch) return;
    const { pathname, search } = window.location;
    if (pathname !== ownPath) return;
    lastRouterSearch.current = routerSearch;
    lastBrowserUrl.current = `${pathname}${search}`;
    const fromUrl = queryFrom(new URLSearchParams(search));
    // So theo query string đã chuẩn hoá để không cắt dấu cách người dùng đang gõ.
    applyState((state) => (
      libraryQueryString(state.query) === libraryQueryString(fromUrl) ? state : { query: fromUrl, allowEmpty: false }
    ));
  }, [routerSearch, ownPath, applyState]);
}

/** Đổi mục từ thanh lọc. Home không được giữ cờ danh sách nên điều hướng sang Thư viện (CR-068). */
function useSwitchSection(query: LibraryQuery, applyState: ApplyState, variant: LibraryVariant) {
  const router = useRouter();
  return React.useCallback((section: ReturnType<typeof librarySection>) => {
    const saved = queryFrom(new URL(librarySectionHref(section), window.location.origin).searchParams);
    const next = { ...saved, sort: query.sort, pageSize: query.pageSize };
    // Không đổi state trước khi push: effect ghi URL sẽ đặt cờ lên `/`, bỏ qua redirect.
    if (variant === 'home' && section !== 'home') router.push(`${LIBRARY_PATH}${libraryQueryString(next)}`);
    else applyState({ query: next, allowEmpty: false });
  }, [query.sort, query.pageSize, applyState, variant, router]);
}

/**
 * search + sort + filter + khoảng ngày + trang đồng bộ hai chiều với URL
 * (Back và link sidebar khôi phục theo URL). State ban đầu lấy từ tham số URL ở mọi pathname.
 */
export function useLibraryState(variant: LibraryVariant) {
  const params = useSearchParams();
  const [state, applyState] = React.useState<LibraryState>(() => ({ query: queryFrom(params), allowEmpty: false }));
  const { query } = state;
  const [view, setView] = React.useState<LibraryView>('grid');
  React.useEffect(() => setView(readView()), []);
  useStoredPageSize(applyState);
  useUrlSync(state, applyState, params.toString(), LIST_PATH[variant]);
  const changeView = (next: LibraryView) => {
    setView(next);
    writeView(next);
  };
  // Đổi search/sort/filter/ngày/tab luôn về trang 1; đổi trang đi qua setPage nên không tự đưa về 1.
  // Tab chỉ tồn tại ở màn không cờ nên canonicalTabQuery bỏ nó khi sang màn gộp (CR-050).
  const setQuery = React.useCallback((next: LibraryQuery | ((current: LibraryQuery) => LibraryQuery)) => {
    applyState(({ query: current, allowEmpty }) => {
      const resolved = typeof next === 'function' ? next(current) : next;
      const query = canonicalTabQuery(resolved.page === 1 ? resolved : { ...resolved, page: 1 });
      return { query, allowEmpty: allowEmpty || libraryFiltersQueryString(query) !== libraryFiltersQueryString(current) };
    });
  }, []);
  const switchSection = useSwitchSection(query, applyState, variant);
  const setPage = React.useCallback((page: number) => {
    applyState((state) => (state.query.page === page ? state : { ...state, query: { ...state.query, page } }));
  }, []);
  // Đổi số bài/trang: nhớ trong localStorage và đưa về trang 1 như filter/search/sort (CR-029).
  const changePageSize = React.useCallback((pageSize: number) => {
    writePageSize(pageSize);
    setQuery((current) => ({ ...current, pageSize }));
  }, [setQuery]);
  return { query, setQuery, switchSection, setPage, changePageSize, view, changeView };
}
