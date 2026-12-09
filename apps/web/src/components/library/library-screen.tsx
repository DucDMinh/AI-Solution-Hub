'use client';

import * as React from 'react';
import { Search, Sheet } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import type { SolutionDTO } from '@aih/contracts';
import { CompareBar } from '@/components/compare/compare-bar';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { Button } from '@/components/ui/button';
import { fetchAllSolutions } from '@/lib/fetch-all-solutions';
import {
  clearedQuery, FILTER_KEYS, libraryQueryString, parseLibraryQuery, readView, solutionsApiQueryString, writeView,
  toggleCardFilter, type CardFilterKey, type LibraryQuery, type LibraryView,
} from '@/lib/library-query';
import { STATUS } from '@/lib/solution-view';
import { useResource } from '@/lib/use-resource';
import { tagOptions, useTagGroups, type TagOption } from '@/lib/use-tags';
import { LibraryFilters } from './library-filters';
import { LibraryStats } from './library-stats';
import { LibraryToolbar } from './library-toolbar';
import { SolutionGrid, SolutionGridSkeleton } from './solution-grid';

type Page = { data: SolutionDTO[]; pagination: { total: number } };

const queryFrom = (search: URLSearchParams) => parseLibraryQuery(Object.fromEntries(search));

/** search + sort + filter đồng bộ hai chiều với URL (Back khôi phục, link sidebar đặt lại). */
function useLibraryState() {
  const params = useSearchParams();
  const [query, setQuery] = React.useState(() => queryFrom(params));
  const [view, setView] = React.useState<LibraryView>('grid');
  React.useEffect(() => setView(readView()), []);
  React.useEffect(() => {
    const next = `${window.location.pathname}${libraryQueryString(query)}`;
    // State `null` để router của Next đồng bộ URL (truyền history.state thì router bỏ qua).
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, '', next);
  }, [query]);
  // Phải đứng sau effect ghi URL. Đọc window.location vì `params` có thể trễ hơn phím đang gõ.
  const routerSearch = params.toString();
  React.useEffect(() => {
    const fromUrl = queryFrom(new URLSearchParams(window.location.search));
    // So theo query string đã chuẩn hoá để không cắt dấu cách người dùng đang gõ.
    setQuery((current) => (libraryQueryString(current) === libraryQueryString(fromUrl) ? current : fromUrl));
  }, [routerSearch]);
  const changeView = (next: LibraryView) => {
    setView(next);
    writeView(next);
  };
  return { query, setQuery, view, changeView };
}

interface ResultsProps {
  query: LibraryQuery;
  view: LibraryView;
  domains: TagOption[];
  onClear: () => void;
  onToggleFilter: (key: CardFilterKey, value: string) => void;
}

function EmptyResults({ query, onClear }: { query: LibraryQuery; onClear: () => void }) {
  const search = query.search.trim();
  const filtered = FILTER_KEYS.some((key) => query[key]);
  if (!search && !filtered) {
    return <EmptyState icon={Sheet} title="Chưa có dữ liệu giải pháp" description="Chạy lệnh seed để nạp dữ liệu mẫu, rồi tải lại trang." />;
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

// Tải đủ mọi trang (API giới hạn 100 mục/trang) để không cắt im lặng danh sách >100.
function Results({ query, view, domains, onClear, onToggleFilter }: ResultsProps) {
  const queryString = libraryQueryString(query);
  const page = useResource(`solutions${queryString}`, async (): Promise<Page> => {
    const solutions = await fetchAllSolutions(solutionsApiQueryString(query));
    return { data: solutions, pagination: { total: solutions.length } };
  });

  if (page.status === 'loading') return <SolutionGridSkeleton />;
  if (page.status === 'error') return <ErrorCallout message="Không tải được danh sách giải pháp." onRetry={page.reload} />;
  const solutions = page.data.data;
  if (solutions.length === 0) return <EmptyResults query={query} onClear={onClear} />;
  const { total } = page.data.pagination;
  return (
    <>
      <p className="mb-3 text-sm text-ink-muted tabular-nums">
        {total} giải pháp{total > solutions.length ? `, đang hiện ${solutions.length}` : ''}
      </p>
      {STATUS_GROUPS.map((status) => {
        const group = solutions.filter((solution) => solution.status === status);
        if (group.length === 0) return null;
        return (
          <section key={status} aria-labelledby={`group-${status}`} className="mb-6">
            <h2 id={`group-${status}`} className="mb-3 text-lg font-bold">{STATUS[status].label}</h2>
            <SolutionGrid solutions={group} view={view} query={query} domains={domains} onToggleFilter={onToggleFilter} />
          </section>
        );
      })}
    </>
  );
}

export function LibraryScreen() {
  const { query, setQuery, view, changeView } = useLibraryState();
  const groups = useTagGroups();
  return (
    <>
      <PageHead title="Thư viện giải pháp" description="Tra cứu và đánh giá các giải pháp AI đã triển khai thực tế." />
      <LibraryStats />
      <LibraryToolbar
        search={query.search}
        sort={query.sort}
        view={view}
        onSearch={(search) => setQuery((current) => ({ ...current, search }))}
        onSort={(sort) => setQuery((current) => ({ ...current, sort }))}
        onView={changeView}
      />
      <LibraryFilters query={query} groups={groups} onChange={setQuery} />
      <Results
        query={query}
        view={view}
        domains={tagOptions(groups, 'domain')}
        onClear={() => setQuery(clearedQuery)}
        onToggleFilter={(key, value) => setQuery((current) => toggleCardFilter(current, key, value))}
      />
      <CompareBar />
    </>
  );
}
