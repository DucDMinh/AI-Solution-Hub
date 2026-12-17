'use client';

import * as React from 'react';
import type { NewsDealsResponse } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { formatVnDateTime } from '@/components/sync/sync-status-data';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apiEnvelope } from '@/lib/api-client';
import type { DealFilter } from '@/lib/news-view';
import { useResource } from '@/lib/use-resource';
import { NEWS_DEAL_GROUP_LABELS, NewsDealFilters } from './news-deal-filters';
import { NewsDealList } from './news-deal-list';

const SEARCH_DELAY_MS = 250;

interface NewsDealsProps {
  initialCode: string;
  position: number | null;
  onClearPosition: () => void;
}

export function NewsDeals({ initialCode, position, onClearPosition }: NewsDealsProps) {
  const [code, setCode] = React.useState(initialCode);
  const [group, setGroup] = React.useState<DealFilter>('all');
  const [keyword, setKeyword] = React.useState('');
  const [appliedKeyword, setAppliedKeyword] = React.useState('');
  const searchInput = React.useRef<HTMLInputElement>(null);
  const trimmedKeyword = keyword.trim();

  React.useEffect(() => {
    if (trimmedKeyword === appliedKeyword) return;
    const timeout = window.setTimeout(() => setAppliedKeyword(trimmedKeyword), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [trimmedKeyword, appliedKeyword]);

  function showAllDeals() {
    onClearPosition();
    setCode('');
    setGroup('all');
    setKeyword('');
    setAppliedKeyword('');
    searchInput.current?.focus();
  }

  const single = position !== null;
  return (
    <>
      <NewsDealFilters keyword={keyword} code={code} group={group} canClear={Boolean(keyword || code || group !== 'all' || single)}
        searchInput={searchInput} onClear={showAllDeals}
        onKeywordChange={(next) => { onClearPosition(); setKeyword(next); }}
        onClusterChange={(next) => {
          if (next === code) return;
          onClearPosition();
          setCode(next);
        }}
        onGroupChange={(next) => {
          if (next === group) return;
          onClearPosition();
          setGroup(next);
        }} />
      {single ? (
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-3">
          <p role="status" className="min-w-0 break-words text-sm text-ink-muted">
            Đang xem 1 deal đã chọn{code ? ` · Mã cụm ${code}` : ''}.
          </p>
          <Button variant="outline" onClick={showAllDeals}>Xem tất cả deal</Button>
        </div>
      ) : null}
      {trimmedKeyword === appliedKeyword
        ? <DealResults key={JSON.stringify([code, group, appliedKeyword, position])} code={code} group={group}
          keyword={appliedKeyword} position={position} />
        : <DealsLoading />}
    </>
  );
}

function DealsLoading() {
  return (
    <div aria-busy="true" aria-label="Danh sách deal" className="mt-4 flex flex-col gap-2">
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
    </div>
  );
}

function DealResults({ code, group, keyword, position }: { code: string; group: DealFilter; keyword: string; position: number | null }) {
  const [page, setPage] = React.useState(1);
  const query = new URLSearchParams({ page: String(page) });
  if (code) query.set('clusterCode', code);
  // `position` + `clusterCode` kết hợp AND; `group` loại trừ position nên giữ `group='all'` khi xem đơn lẻ.
  if (position !== null) query.set('position', String(position));
  if (group !== 'all') query.set('group', group);
  if (keyword) query.set('q', keyword);
  const url = `/api/news/deals?${query}`;
  const results = useResource(url, () => apiEnvelope<NewsDealsResponse>(url));
  if (results.status === 'loading') return <DealsLoading />;
  if (results.status === 'error') {
    return <div className="mt-4"><ErrorCallout message="Không tải được danh sách deal." onRetry={results.reload} /></div>;
  }

  const { data, pagination, lastSyncedAt } = results.data;
  const filters = [keyword && `“${keyword}”`, code, group !== 'all' && NEWS_DEAL_GROUP_LABELS[group]].filter(Boolean);
  return (
    <div className="mt-4 min-w-0">
      <p role="status" className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 break-words text-sm text-ink-muted">
        <strong className="text-base text-ink">{pagination.total} deal</strong>
        {filters.length > 0 ? <span className="min-w-0 [overflow-wrap:anywhere]">{filters.join(' · ')}</span> : null}
      </p>
      {data.length > 0 ? <NewsDealList deals={data} /> : (
        <p className="rounded-[var(--radius-lg)] border-[1.5px] border-dashed border-line-strong bg-surface px-[1.125rem] py-8 text-center text-ink-muted">
          {position !== null
            ? 'Deal đã chọn không còn trong dữ liệu đồng bộ.'
            : pagination.total > 0 ? 'Không còn deal ở trang này.' : filters.length > 0 ? 'Không có deal khớp với bộ lọc.' : 'Chưa có dữ liệu deal.'}
        </p>
      )}
      {pagination.totalPages > 1 || page > 1 ? (
        <nav aria-label="Phân trang deal" className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(Math.min(page - 1, Math.max(pagination.totalPages, 1)))}>Trang trước</Button>
          <span className="text-sm text-ink-muted">Trang {page} / {Math.max(pagination.totalPages, 1)}</span>
          <Button variant="outline" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Trang sau</Button>
        </nav>
      ) : null}
      {lastSyncedAt ? <p className="mt-4 text-sm text-ink-muted">Đồng bộ lần cuối: {formatVnDateTime(lastSyncedAt)}</p> : null}
    </div>
  );
}
