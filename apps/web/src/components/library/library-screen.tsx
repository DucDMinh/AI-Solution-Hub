'use client';

import * as React from 'react';
import { Search, Sheet } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { Button } from '@/components/ui/button';
import { apiEnvelope } from '@/lib/api-client';
import { libraryQueryString, parseLibraryQuery, readView, writeView, type LibraryView } from '@/lib/library-query';
import { useResource } from '@/lib/use-resource';
import { LibraryStats } from './library-stats';
import { LibraryToolbar } from './library-toolbar';
import { SolutionGrid, SolutionGridSkeleton } from './solution-grid';

type Page = { data: SolutionDTO[]; pagination: { total: number } };

const queryFrom = (search: URLSearchParams) => parseLibraryQuery(Object.fromEntries(search));

/** search + sort đồng bộ hai chiều với URL (Back khôi phục, link sidebar đặt lại). */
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
  search: string;
  view: LibraryView;
  queryString: string;
  onClear: () => void;
}

// Layer 0: một trang 100 mục; phân trang đầy đủ ở task 1.05.
function Results({ search, view, queryString, onClear }: ResultsProps) {
  const separator = queryString ? '&' : '?';
  const url = `/api/solutions${queryString}${separator}pageSize=100`;
  const page = useResource(url, () => apiEnvelope<Page>(url));

  if (page.status === 'loading') return <SolutionGridSkeleton />;
  if (page.status === 'error') return <ErrorCallout message="Không tải được danh sách giải pháp." onRetry={page.reload} />;
  if (page.data.data.length === 0) {
    return search ? (
      <EmptyState
        icon={Search}
        title="Không tìm thấy giải pháp phù hợp"
        description={`Không có kết quả cho "${search}".`}
        action={<Button onClick={onClear}>Xoá tìm kiếm</Button>}
      />
    ) : (
      <EmptyState icon={Sheet} title="Chưa có dữ liệu giải pháp" description="Chạy lệnh seed để nạp dữ liệu mẫu, rồi tải lại trang." />
    );
  }
  const { total } = page.data.pagination;
  return (
    <>
      <p className="mb-3 text-sm text-ink-muted tabular-nums">
        {total} giải pháp{total > page.data.data.length ? `, đang hiện ${page.data.data.length}` : ''}
      </p>
      <SolutionGrid solutions={page.data.data} view={view} query={queryString} />
    </>
  );
}

export function LibraryScreen() {
  const { query, setQuery, view, changeView } = useLibraryState();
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
      <Results
        search={query.search.trim()}
        view={view}
        queryString={libraryQueryString(query)}
        onClear={() => setQuery((current) => ({ ...current, search: '' }))}
      />
    </>
  );
}
