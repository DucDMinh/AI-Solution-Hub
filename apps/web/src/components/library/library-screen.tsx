'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpenCheck, Search, Sheet } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { usePicks } from '@/components/layout/picks-provider';
import { Button } from '@/components/ui/button';
import { apiEnvelope } from '@/lib/api-client';
import { useFilterCounts } from '@/lib/filter-counts';
import {
  clearedQuery, DEFAULT_PAGE_SIZE, FILTER_KEYS, libraryQueryString, libraryReadScope, PAGE_SIZE_OPTIONS, parseLibraryQuery, readStoredPageSize, readView,
  solutionsApiQueryString, writePageSize, writeView, toggleLibraryTag, type LibraryQuery, type LibraryView,
} from '@/lib/library-query';
import { STATUS } from '@/lib/solution-view';
import { useResource } from '@/lib/use-resource';
import { tagOptions, useScopedTagCounts, useTagGroups, type TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { LibraryFilters } from './library-filters';
import { LibraryPagination } from './library-pagination';
import { LibraryToolbar } from './library-toolbar';
import { SolutionGrid, SolutionGridSkeleton } from './solution-grid';

type Page = { data: SolutionDTO[]; pagination: { total: number; totalPages: number } };
type LoadedPage = Page & { fetchedBefore: number };

const queryFrom = (search: URLSearchParams) => parseLibraryQuery(Object.fromEntries(search));

/**
 * search + sort + filter + khoảng ngày + trang đồng bộ hai chiều với URL
 * (Back khôi phục, link sidebar đặt lại).
 */
function useLibraryState() {
  const params = useSearchParams();
  const [query, applyQuery] = React.useState(() => queryFrom(params));
  const [view, setView] = React.useState<LibraryView>('grid');
  React.useEffect(() => setView(readView()), []);
  // URL không có pageSize hợp lệ mới dùng lựa chọn đã nhớ. Chạy sau mount để server/client render
  // giống nhau (tránh hydration mismatch); URL hợp lệ luôn thắng giá trị đã nhớ.
  React.useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('pageSize');
    const explicit = raw !== null && /^\d+$/.test(raw) && PAGE_SIZE_OPTIONS.includes(Number(raw));
    if (explicit) return;
    const stored = readStoredPageSize();
    if (stored !== DEFAULT_PAGE_SIZE) applyQuery((current) => (current.pageSize === stored ? current : { ...current, pageSize: stored }));
  }, []);
  React.useEffect(() => {
    const next = `${window.location.pathname}${libraryQueryString(query)}`;
    // State `null` để router của Next đồng bộ URL (truyền history.state thì router bỏ qua).
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, '', next);
  }, [query]);
  // Phải đứng sau effect ghi URL. Đọc window.location vì `params` có thể trễ hơn phím đang gõ.
  const routerSearch = params.toString();
  const firstRouterSync = React.useRef(true);
  React.useEffect(() => {
    // Bỏ lượt đầu: state vừa khởi tạo từ URL (và có thể đã áp pageSize đã nhớ); đọc lại lúc này
    // sẽ xoá lựa chọn đó trước khi effect ghi URL kịp cập nhật.
    if (firstRouterSync.current) {
      firstRouterSync.current = false;
      return;
    }
    const fromUrl = queryFrom(new URLSearchParams(window.location.search));
    // So theo query string đã chuẩn hoá để không cắt dấu cách người dùng đang gõ.
    applyQuery((current) => (libraryQueryString(current) === libraryQueryString(fromUrl) ? current : fromUrl));
  }, [routerSearch]);
  const changeView = (next: LibraryView) => {
    setView(next);
    writeView(next);
  };
  // Đổi search/sort/filter/ngày luôn về trang 1; đổi trang đi qua setPage nên không tự đưa về 1.
  const setQuery = React.useCallback((next: LibraryQuery | ((current: LibraryQuery) => LibraryQuery)) => {
    applyQuery((current) => {
      const resolved = typeof next === 'function' ? next(current) : next;
      return resolved.page === 1 ? resolved : { ...resolved, page: 1 };
    });
  }, []);
  const setPage = React.useCallback((page: number) => {
    applyQuery((current) => (current.page === page ? current : { ...current, page }));
  }, []);
  // Đổi số bài/trang: nhớ trong localStorage và đưa về trang 1 như filter/search/sort (CR-029).
  const changePageSize = React.useCallback((pageSize: number) => {
    writePageSize(pageSize);
    setQuery((current) => ({ ...current, pageSize }));
  }, [setQuery]);
  return { query, setQuery, setPage, changePageSize, view, changeView };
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
}

function EmptyResults({ query, onClear }: { query: LibraryQuery; onClear: () => void }) {
  const { readCount, readRevision } = usePicks();
  const search = query.search.trim();
  // Khoảng ngày là điều kiện đang lọc (CR-016), tính cả khi chỉ có một đầu.
  const filtered = FILTER_KEYS.some((key) => query[key]) || Boolean(query.updatedFrom || query.updatedTo);
  if (!search && !filtered) {
    if (readCount === 0 && readRevision === 0) {
      return <EmptyState icon={Sheet} title="Chưa có dữ liệu giải pháp" description="Chạy lệnh seed để nạp dữ liệu mẫu, rồi tải lại trang." />;
    }
    return (
      <EmptyState
        icon={BookOpenCheck}
        title="Không còn giải pháp chưa đọc"
        description="Bạn có thể mở mục Đã đọc để xem lại các giải pháp."
        action={<Link href="/?read=1" className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-brand-hover">Xem mục Đã đọc</Link>}
      />
    );
  }
  return (
    <EmptyState
      icon={Search}
      title="Không tìm thấy giải pháp phù hợp"
      description={filtered ? 'Không có kết quả cho các điều kiện đang lọc.' : `Không có kết quả cho "${search}".`}
      action={<Button onClick={onClear}>{filtered ? 'Xoá bộ lọc' : 'Xoá tìm kiếm'}</Button>}
    />
  );
}

const STATUS_GROUPS = ['new', 'archive'] as const;

/** Hiển thị một trang đã tải ở `LibraryScreen` (trang đó cũng cấp tổng số cho pill toolbar, CR-032). */
function Results({ onClear, resource, data, ...gridProps }: ResultsProps) {
  const { query } = gridProps;
  const total = data?.pagination.total ?? 0;

  if (resource.status === 'loading') return <SolutionGridSkeleton />;
  if (resource.status === 'error') return <ErrorCallout message="Không tải được danh sách giải pháp." onRetry={resource.reload} />;
  if (!data) return <SolutionGridSkeleton />;
  if (total === 0) return <EmptyResults query={query} onClear={onClear} />;
  const solutions = data.data;
  // Trang vượt tổng chưa clamp xong: giữ skeleton thay vì báo "không có kết quả" sai.
  if (solutions.length === 0) return <SolutionGridSkeleton />;

  return (
    <>
      {STATUS_GROUPS.map((status) => {
        const group = solutions.filter((solution) => solution.status === status);
        if (group.length === 0) return null;
        const isNew = status === 'new';
        return (
          <section key={status} aria-labelledby={`group-${status}`} className="mb-6">
            <h2
              id={`group-${status}`}
              className={cn(
                'mb-3 flex items-center gap-2 text-lg font-bold',
                isNew && 'rounded-[var(--radius-md)] border-s-4 border-s-[var(--info-ink)] bg-[var(--info-bg)] px-3 py-2 text-[var(--info-ink)]',
              )}
            >
              {!isNew ? <span aria-hidden="true" className="size-2 rounded-[var(--radius-pill)] bg-ink-faint" /> : null}
              {STATUS[status].label}{' '}
              <span className="inline-flex h-[22px] min-w-7 items-center justify-center rounded-[var(--radius-pill)] bg-surface-sunken px-2 text-xs font-bold text-ink-muted tabular-nums">
                ({group.length})
              </span>
            </h2>
            <SolutionGrid solutions={group} fetchedBefore={data.fetchedBefore} {...gridProps} />
          </section>
        );
      })}
    </>
  );
}

export function LibraryScreen() {
  const { query, setQuery, setPage, changePageSize, view, changeView } = useLibraryState();
  const { order, readRevision } = usePicks();
  const groups = useTagGroups();
  const readScope = libraryReadScope(query);
  const { counts, refresh: refreshFilterCounts } = useFilterCounts(readScope);
  const { groups: scopedGroups, refresh: refreshTagCounts } = useScopedTagCounts(readScope);
  // Tải đúng một trang theo `pageSize` của query (mặc định 10, CR-029) — không tải toàn bộ danh sách (CR-021).
  // Đặt fetch ở màn hình để pill tổng số trong toolbar dùng cùng `pagination.total` (CR-032).
  const apiQuery = solutionsApiQueryString(query);
  const resource = useResource(`solutions?${apiQuery}`, async (): Promise<LoadedPage> => {
    const fetchedBefore = order.current;
    return { ...await apiEnvelope<Page>(`/api/solutions?${apiQuery}`), fetchedBefore };
  });
  const data = resource.status === 'ready' ? resource.data : undefined;
  const toolbarRef = React.useRef<HTMLElement>(null);
  const resultsRef = React.useRef<HTMLDivElement>(null);
  const focusedResult = React.useRef<{ element: Element; query: string; order: number } | null>(null);
  const seenReadRevision = React.useRef(readRevision);
  const refreshList = resource.refresh;

  React.useEffect(() => {
    if (seenReadRevision.current === readRevision) return;
    seenReadRevision.current = readRevision;
    const active = document.activeElement;
    focusedResult.current = active && resultsRef.current?.contains(active)
      ? { element: active, query: apiQuery, order: order.current }
      : null;
    refreshList();
    if (readScope !== undefined) {
      refreshFilterCounts();
      refreshTagCounts();
    }
  }, [apiQuery, order, readRevision, readScope, refreshList, refreshFilterCounts, refreshTagCounts]);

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
    if (!data) return;
    const { total, totalPages } = data.pagination;
    if (total > 0 && totalPages > 0 && query.page > totalPages) setPage(totalPages);
  }, [data, query.page, setPage]);

  return (
    <>
      <section ref={toolbarRef} tabIndex={-1} aria-label="Tìm kiếm và lọc giải pháp" className="mb-5 rounded-[var(--radius-2xl)] border border-line bg-surface p-3 shadow-xs sm:p-3.5">
        <h1 className="sr-only">Thư viện giải pháp</h1>
        <LibraryToolbar
          search={query.search}
          sort={query.sort}
          view={view}
          total={data?.pagination.total}
          onSearch={(search) => setQuery((current) => ({ ...current, search }))}
          onSort={(sort) => setQuery((current) => ({ ...current, sort }))}
          onView={changeView}
        />
        <LibraryFilters
          query={query} groups={groups} countedGroups={readScope === undefined ? groups : scopedGroups}
          counts={counts} onChange={setQuery}
        />
      </section>
      <div ref={resultsRef}>
        <Results
          query={query}
          view={view}
          resource={resource}
          data={data}
          domains={tagOptions(groups, 'domain')}
          tagLabels={tagOptions(groups, 'device_tag', 'custom_tag')}
          onClear={() => setQuery(clearedQuery)}
          onToggleTag={(slug) => setQuery((current) => toggleLibraryTag(current, slug))}
        />
      </div>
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
