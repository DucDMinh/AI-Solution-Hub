'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import type { SolutionDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { usePicks } from '@/components/layout/picks-provider';
import { apiEnvelope } from '@/lib/api-client';
import { useFilterCounts, useHomeToolbarTotal, useOtherTabTotal } from '@/lib/filter-counts';
import {
  canonicalTabQuery, clearedQuery, DEFAULT_PAGE_SIZE, homeTab, libraryQueryString, libraryReadScope, librarySection, PAGE_SIZE_OPTIONS,
  parseLibraryQuery, readStoredPageSize, readView, solutionsApiQueryString, writePageSize, writeView,
  toggleLibraryTag, type LibraryQuery, type LibraryTab, type LibraryView,
} from '@/lib/library-query';
import { libraryFiltersQueryString, librarySectionHref, rememberLibraryFilters } from '@/lib/library-section-filters';
import { useResource } from '@/lib/use-resource';
import { tagOptions, useScopedTagCounts, useTagGroups, type TagOption } from '@/lib/use-tags';
import { EmptyResults, type OtherTab } from './library-empty-results';
import { LibraryFilters } from './library-filters';
import { LibraryPagination } from './library-pagination';
import { LibraryTabs, TAB_PANEL_ID, tabId } from './library-tabs';
import { LibraryToolbar } from './library-toolbar';
import { SolutionGrid, SolutionGridSkeleton } from './solution-grid';
import { afterScrolledWrites } from '@/lib/scrolled-solutions';
import { useScrolledSolutions } from './use-scrolled-solutions';
import { keepsInLibraryView } from './visible-solutions';

type Page = { data: SolutionDTO[]; pagination: { total: number; totalPages: number } };
type LoadedPage = Page & { fetchedBefore: number };

const queryFrom = (search: URLSearchParams) => parseLibraryQuery(Object.fromEntries(search));

/**
 * search + sort + filter + khoảng ngày + trang đồng bộ hai chiều với URL
 * (Back và link sidebar khôi phục theo URL).
 */
function useLibraryState() {
  const params = useSearchParams();
  const [{ query, allowEmpty }, applyQuery] = React.useState(() => ({ query: queryFrom(params), allowEmpty: false }));
  const [view, setView] = React.useState<LibraryView>('grid');
  React.useEffect(() => setView(readView()), []);
  // URL không có pageSize hợp lệ mới dùng lựa chọn đã nhớ. Chạy sau mount để server/client render
  // giống nhau (tránh hydration mismatch); URL hợp lệ luôn thắng giá trị đã nhớ.
  React.useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('pageSize');
    const explicit = raw !== null && /^\d+$/.test(raw) && PAGE_SIZE_OPTIONS.includes(Number(raw));
    if (explicit) return;
    const stored = readStoredPageSize();
    if (stored !== DEFAULT_PAGE_SIZE) applyQuery((state) => (
      state.query.pageSize === stored ? state : { ...state, query: { ...state.query, pageSize: stored } }
    ));
  }, []);
  const routerSearch = params.toString();
  const lastRouterSearch = React.useRef(routerSearch);
  const lastBrowserUrl = React.useRef<string | null>(null);
  React.useEffect(() => {
    // Nếu cùng lượt render có URL mới từ router, đọc URL đích trước khi ghi query cũ.
    const { pathname, search } = window.location;
    const browserUrl = `${pathname}${search}`;
    if (lastRouterSearch.current !== routerSearch || (lastBrowserUrl.current && lastBrowserUrl.current !== browserUrl)) return;
    const next = `${pathname}${libraryQueryString(query)}`;
    // State `null` để router của Next đồng bộ URL (truyền history.state thì router bỏ qua).
    if (next !== browserUrl) window.history.replaceState(null, '', next);
    lastBrowserUrl.current = next;
    rememberLibraryFilters(query, allowEmpty);
  }, [query, allowEmpty, routerSearch]);
  // Phải đứng sau effect ghi URL. Đọc window.location vì `params` có thể trễ hơn phím đang gõ.
  React.useEffect(() => {
    if (lastRouterSearch.current === routerSearch) return;
    lastRouterSearch.current = routerSearch;
    const { pathname, search } = window.location;
    lastBrowserUrl.current = `${pathname}${search}`;
    const fromUrl = queryFrom(new URLSearchParams(search));
    // So theo query string đã chuẩn hoá để không cắt dấu cách người dùng đang gõ.
    applyQuery((state) => (
      libraryQueryString(state.query) === libraryQueryString(fromUrl) ? state : { query: fromUrl, allowEmpty: false }
    ));
  }, [routerSearch]);
  const changeView = (next: LibraryView) => {
    setView(next);
    writeView(next);
  };
  // Đổi search/sort/filter/ngày/tab luôn về trang 1; đổi trang đi qua setPage nên không tự đưa về 1.
  // Tab chỉ tồn tại trên trang chủ nên canonicalTabQuery bỏ nó khi sang màn gộp (CR-050).
  const setQuery = React.useCallback((next: LibraryQuery | ((current: LibraryQuery) => LibraryQuery)) => {
    applyQuery(({ query: current, allowEmpty }) => {
      const resolved = typeof next === 'function' ? next(current) : next;
      const query = canonicalTabQuery(resolved.page === 1 ? resolved : { ...resolved, page: 1 });
      return { query, allowEmpty: allowEmpty || libraryFiltersQueryString(query) !== libraryFiltersQueryString(current) };
    });
  }, []);
  const switchSection = React.useCallback((section: ReturnType<typeof librarySection>) => {
    const saved = queryFrom(new URL(librarySectionHref(section), window.location.origin).searchParams);
    applyQuery(({ query }) => ({ query: { ...saved, sort: query.sort, pageSize: query.pageSize }, allowEmpty: false }));
  }, []);
  const setPage = React.useCallback((page: number) => {
    applyQuery((state) => (state.query.page === page ? state : { ...state, query: { ...state.query, page } }));
  }, []);
  // Đổi số bài/trang: nhớ trong localStorage và đưa về trang 1 như filter/search/sort (CR-029).
  const changePageSize = React.useCallback((pageSize: number) => {
    writePageSize(pageSize);
    setQuery((current) => ({ ...current, pageSize }));
  }, [setQuery]);
  return { query, setQuery, switchSection, setPage, changePageSize, view, changeView };
}

interface ResultsProps {
  query: LibraryQuery;
  view: LibraryView;
  domains: TagOption[];
  tagLabels: TagOption[];
  resource: ReturnType<typeof useResource<LoadedPage>>;
  data: LoadedPage | undefined;
  onClear: () => void;
  onToggleTag: (slug: string) => void;
  otherTab?: OtherTab;
}

/** Hiển thị một trang của danh sách trong phạm vi đang mở. */
function Results({ onClear, resource, data, otherTab, ...gridProps }: ResultsProps) {
  const { query } = gridProps;
  const { withEdits } = usePicks();
  const total = data?.pagination.total ?? 0;

  if (resource.status === 'loading') return <SolutionGridSkeleton />;
  if (resource.status === 'error') return <ErrorCallout message="Không tải được danh sách giải pháp." onRetry={resource.reload} />;
  if (!data) return <SolutionGridSkeleton />;
  if (total === 0) return <EmptyResults query={query} onClear={onClear} otherTab={otherTab} />;
  // Bài vừa đổi Đã đọc, Thích, Shortlist hoặc Khả thi rời danh sách ngay, trước khi API trả về (CR-051, CR-057).
  const shown = data.data.filter((solution) => keepsInLibraryView(withEdits(solution, data.fetchedBefore), query));
  // Trang vượt tổng hoặc cả trang vừa bị ẩn: giữ skeleton tới khi tải lại xong, không báo "không có kết quả" sai.
  if (shown.length === 0) {
    // Cả trang bị ẩn và lượt tải nền lỗi: cho thử lại thay vì skeleton mãi; đang tải nền thì vẫn skeleton.
    if (resource.refreshFailed) return <ErrorCallout message="Không tải được danh sách giải pháp." onRetry={resource.reload} />;
    return <SolutionGridSkeleton />;
  }

  return <SolutionGrid solutions={shown} fetchedBefore={data.fetchedBefore} {...gridProps} />;
}

export function LibraryScreen() {
  const { query, setQuery, switchSection, setPage, changePageSize, view, changeView } = useLibraryState();
  const { order, readRevision, pickRevisions, pendingPicks, shortlistListRevision } = usePicks();
  const groups = useTagGroups({ swr: true });
  const readScope = libraryReadScope(query);
  const section = librarySection(query);
  // Tab Mới / Lưu trữ chỉ có ở trang chủ; ba màn gộp không gửi `status` (CR-050).
  const tab = readScope === 'false' ? homeTab(query) : undefined;
  const otherTab: LibraryTab = tab === 'archive' ? 'new' : 'archive';
  const membershipRevision = section === 'liked' ? pickRevisions.isLiked
    : section === 'shortlisted' ? pickRevisions.isShortlisted : readRevision;
  // Shortlist còn đổi Khả thi. Tách lần ghi này khỏi revision thành viên của mục để cả số đếm enum được cập nhật.
  const counts = useFilterCounts(section, membershipRevision, pickRevisions.isShortlisted);
  const { groups: scopedGroups, ready: scopedTagsReady } = useScopedTagCounts(section, membershipRevision);
  const {
    status: otherStatus, total: otherTotal, refresh: refreshOtherTotal, stale: otherStale, refreshFailed: otherRefreshFailed,
  } = useOtherTabTotal(query, otherTab, tab !== undefined);
  const { total: homeTotal, refresh: refreshHomeTotal } = useHomeToolbarTotal(query, tab !== undefined);
  // Tổng của tab đang mở vẫn hiện khi chỉ đổi trang/sắp xếp/lọc đang tải, cùng tab (CR-050): không nháy "—".
  const lastOpenTotal = React.useRef<{ tab: LibraryTab; total: number } | undefined>(undefined);
  // Tải đúng một trang theo `pageSize` của query (mặc định 10, CR-029) — không tải toàn bộ danh sách (CR-021).
  const apiQuery = solutionsApiQueryString(query);
  // SWR (CR-051): quay lại tab/bộ lọc đã xem thì hiện ngay trang cũ, rồi tải nền; `fetchedBefore` đi kèm trang cache.
  const resource = useResource(`solutions?${apiQuery}`, async (): Promise<LoadedPage> => {
    const fetchedBefore = order.current;
    const pending = tab && afterScrolledWrites();
    if (pending) await pending;
    return { ...await apiEnvelope<Page>(`/api/solutions?${apiQuery}`), fetchedBefore };
  }, { swr: true });
  const data = resource.status === 'ready' ? resource.data : undefined;
  const toolbarRef = React.useRef<HTMLElement>(null);
  const resultsRef = React.useRef<HTMLDivElement>(null);
  const scrolled = useScrolledSolutions(resultsRef, tab === 'new' && !resource.stale, data, view);
  const focusedResult = React.useRef<{ element: Element; query: string; order: number } | null>(null);
  // Bài rời danh sách ngay khi bấm (CR-051, CR-057), nên lúc effect chạy focus đã mất: nhớ phần tử focus gần nhất.
  const lastResultFocus = React.useRef<Element | null>(null);
  const refreshList = resource.refresh;
  const likedRevision = pickRevisions.isLiked;
  // Mỗi revision theo dõi riêng: đổi mục không đổi revision nên không kích hoạt tải lại (CR-057).
  const seenRevisions = React.useRef({ read: readRevision, liked: likedRevision, added: shortlistListRevision });
  // Đổi Shortlist qua form Chi tiết hoặc bật bằng nút tải lại ở đây; bỏ bằng nút đã có refreshResources nên không tải lại hai lần.
  const followsLiked = Boolean(query.liked);
  const followsShortlist = Boolean(query.shortlisted || query.feasibility);

  React.useEffect(() => {
    const seen = seenRevisions.current;
    seenRevisions.current = { read: readRevision, liked: likedRevision, added: shortlistListRevision };
    const changed = seen.read !== readRevision
      || (followsLiked && seen.liked !== likedRevision)
      || (followsShortlist && seen.added !== shortlistListRevision);
    if (!changed) return;
    const active = document.activeElement;
    const lost = lastResultFocus.current;
    const element = active && resultsRef.current?.contains(active) ? active : lost?.isConnected === false ? lost : null;
    focusedResult.current = element ? { element, query: apiQuery, order: order.current } : null;
    refreshList();
    if (tab !== undefined) {
      refreshOtherTotal();
      refreshHomeTotal();
    }
  }, [
    apiQuery, order, readRevision, likedRevision, shortlistListRevision, followsLiked, followsShortlist,
    tab, refreshList, refreshOtherTotal, refreshHomeTotal,
  ]);

  React.useLayoutEffect(() => {
    const focus = focusedResult.current;
    if (!focus) return;
    if (focus.query !== apiQuery) focusedResult.current = null;
    else if (data && data.fetchedBefore >= focus.order) {
      focusedResult.current = null;
      if (!focus.element.isConnected && document.activeElement === document.body) toolbarRef.current?.focus({ preventScroll: true });
    }
  }, [apiQuery, data]);

  const sizeRequest = React.useRef<{ apiQuery: string; total: number } | undefined>(undefined);
  const pendingSize = resource.status === 'loading' && sizeRequest.current?.apiQuery === apiQuery ? sizeRequest.current : undefined;
  const pagination = data?.data.length ? data.pagination : pendingSize && {
    total: pendingSize.total, totalPages: Math.ceil(pendingSize.total / query.pageSize),
  };

  React.useEffect(() => {
    if (resource.status !== 'loading') sizeRequest.current = undefined;
  }, [resource.status]);

  function selectPageSize(pageSize: number) {
    if (pageSize === query.pageSize) return;
    // Giữ điểm focus của bộ chọn trong lúc trang mới đang tải.
    if (pagination) {
      sizeRequest.current = { apiQuery: solutionsApiQueryString({ ...query, page: 1, pageSize }), total: pagination.total };
    }
    changePageSize(pageSize);
  }

  // Chỉ khi người dùng bấm Trước/Sau mới cuộn lên đầu; không đặt trong setPage vì effect clamp cũng gọi nó.
  function changePage(page: number) {
    setPage(page);
    window.scrollTo({ top: 0 });
  }

  // Trang vượt tổng (`?page=999`, filter rút ngắn danh sách) → về trang cuối; effect chạy lại
  // với trang đã hợp lệ nên không lặp vô hạn.
  React.useEffect(() => {
    // Trang cache chưa tải lại có thể là trang vượt tổng cũ: không clamp theo nó (CR-051).
    if (!data || resource.stale) return;
    const { total, totalPages } = data.pagination;
    if (total > 0 && totalPages > 0 && query.page > totalPages) setPage(totalPages);
  }, [data, query.page, setPage, resource.stale]);

  // Thẻ ẩn lạc quan mất focus cùng lúc với DOM: chuyển về thanh lọc; lưu lỗi thì trả focus về đúng nút (CR-051).
  React.useEffect(() => {
    const lost = lastResultFocus.current;
    if (!lost || lost.isConnected) return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== toolbarRef.current) return;
    const label = lost.getAttribute('aria-label');
    const same = Array.from(resultsRef.current?.querySelectorAll<HTMLElement>('[aria-label]') ?? [])
      .find((element) => element.getAttribute('aria-label') === label);    if (same) {
      lastResultFocus.current = same;
      same.focus({ preventScroll: true });
    } else {
      toolbarRef.current?.focus({ preventScroll: true });
    }
  }, [pendingPicks]);

  // Badge của mỗi tab đếm độc lập; pill ở trang chủ dùng tổng gộp (CR-053).
  React.useEffect(() => {
    if (data && tab) lastOpenTotal.current = { tab, total: data.pagination.total };
  }, [data, tab]);
  const openTotal = data?.pagination.total ?? (lastOpenTotal.current?.tab === tab ? lastOpenTotal.current?.total : undefined);
  const tabCounts: Record<LibraryTab, number | undefined> = tab === 'archive'
    ? { new: otherTotal, archive: openTotal }
    : { new: openTotal, archive: otherTotal };
  const autoSwitchedSignature = React.useRef<string | undefined>(undefined);
  const stayOnNewSignature = React.useRef<string | undefined>(undefined);
  const changeTab = (next: LibraryTab) => {
    // CR-066: người dùng chủ động quay lại Mới sau lượt tự chuyển thì giữ Mới cho bộ lọc hiện tại.
    const signature = libraryFiltersQueryString(query);
    if (next === 'new' && autoSwitchedSignature.current === signature) stayOnNewSignature.current = signature;
    setQuery((current) => ({ ...current, status: next }));
  };
  // CR-066: tab Mới hết bài thì tự mở Lưu trữ trang 1, mỗi bộ lọc một lần. Chỉ dựa vào hai tổng đã tải
  // thành công (không cache cũ, không lượt nền lỗi) và không chạy khi còn thay đổi đang lưu.
  const lastSignature = React.useRef(libraryFiltersQueryString(query));
  React.useEffect(() => {
    if (tab !== 'new' || pendingPicks.size > 0) return;
    if (resource.status !== 'ready' || resource.stale || resource.refreshFailed) return;
    if (otherStatus !== 'ready' || otherStale || otherRefreshFailed) return;
    if (!data || data.pagination.total !== 0 || !otherTotal) return;
    const signature = libraryFiltersQueryString(query);
    if (lastSignature.current !== signature) {
      lastSignature.current = signature;
      autoSwitchedSignature.current = undefined;
      stayOnNewSignature.current = undefined;
    }
    if (stayOnNewSignature.current === signature) return;
    autoSwitchedSignature.current = signature;
    setQuery((current) => ({ ...current, status: 'archive' }));
  }, [
    tab, pendingPicks, resource.status, resource.stale, resource.refreshFailed,
    otherStatus, otherStale, otherRefreshFailed, data, otherTotal, query, setQuery,
  ]);
  const otherTabHint: OtherTab | undefined = tab === undefined
    ? undefined
    : { tab: otherTab, status: otherStatus, total: otherTotal, onSwitch: changeTab };

  return (
    <>
      <section ref={toolbarRef} tabIndex={-1} aria-label="Tìm kiếm và lọc giải pháp" className="mb-5 rounded-[var(--radius-2xl)] border border-line bg-surface p-3 shadow-xs sm:p-3.5">
        <h1 className="sr-only">Thư viện giải pháp</h1>
        <LibraryToolbar
          search={query.search}
          sort={query.sort}
          view={view}
          readScope={readScope}
          total={tab === undefined ? data?.pagination.total : homeTotal}
          onSearch={(search) => setQuery((current) => ({ ...current, search }))}
          onSort={(sort) => setQuery((current) => ({ ...current, sort }))}
          onView={changeView}
        />
        <LibraryFilters
          query={query} groups={groups} countedGroups={scopedGroups} tagCountsReady={scopedTagsReady}
          counts={counts} onChange={setQuery}
          onSectionChange={switchSection}
        />
      </section>
      <h2 className="sr-only">Danh sách giải pháp</h2>
      {tab ? <LibraryTabs tab={tab} counts={tabCounts} onChange={changeTab} /> : null}
      <div
        ref={resultsRef}
        onFocus={(event) => { lastResultFocus.current = event.target; }}
        id={tab ? TAB_PANEL_ID : undefined}
        role={tab ? 'tabpanel' : undefined}
        aria-labelledby={tab ? tabId(tab) : undefined}
      >
        <Results
          query={query}
          view={view}
          resource={resource}
          data={data}
          domains={tagOptions(groups, 'domain')}
          tagLabels={tagOptions(groups, 'device_tag', 'custom_tag')}
          onClear={() => setQuery(clearedQuery)}
          onToggleTag={(slug) => setQuery((current) => toggleLibraryTag(current, slug))}
          otherTab={otherTabHint}
        />
      </div>
      {scrolled.hasError && <ErrorCallout message="Không lưu được các giải pháp đã lướt qua." onRetry={() => {
        scrolled.retry();
        if (tab === 'archive') {
          resource.refresh();
          refreshOtherTotal();
        }
      }} />}
      {pagination ? <LibraryPagination
        page={query.page}
        total={pagination.total}
        totalPages={Math.max(pagination.totalPages, 1)}
        pageSize={query.pageSize}
        loading={Boolean(pendingSize)}
        onChange={changePage}
        onPageSizeChange={selectPageSize}
      /> : null}
    </>
  );
}
