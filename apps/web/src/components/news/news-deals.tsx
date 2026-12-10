'use client';

import * as React from 'react';
import type { NewsDealsResponse } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { formatVnDateTime } from '@/components/sync/sync-status-data';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { apiEnvelope } from '@/lib/api-client';
import { DEAL_FILTER_LABELS, DEAL_FILTER_ORDER, type DealFilter } from '@/lib/news-view';
import { useResource } from '@/lib/use-resource';
import { NewsDealList } from './news-deal-list';

const CODE_FILTER_DELAY_MS = 250;

export function NewsDeals({ initialCode }: { initialCode: string }) {
  const [code, setCode] = React.useState(initialCode);
  const [appliedCode, setAppliedCode] = React.useState(initialCode.trim());
  const [group, setGroup] = React.useState<DealFilter>('all');
  const codeInput = React.useRef<HTMLInputElement>(null);
  const trimmedCode = code.trim();

  React.useEffect(() => {
    if (trimmedCode === appliedCode) return;
    // Avoid issuing a request for each keystroke while entering a full code.
    const timeout = window.setTimeout(() => setAppliedCode(trimmedCode), CODE_FILTER_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [trimmedCode, appliedCode]);

  function selectGroup(value: string) {
    const next = DEAL_FILTER_ORDER.find((option) => option === value) ?? 'all';
    if (next !== 'all') {
      setCode('');
      setAppliedCode('');
    }
    setGroup(next);
  }

  return (
    <>
      <div role="group" aria-label="Lọc deal" className="grid min-w-0 items-end gap-3 rounded-[var(--radius-xl)] border border-line bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">
          Mã cụm tin
          <Input ref={codeInput} value={code} placeholder="Tất cả mã cụm" autoComplete="off" spellCheck={false} onChange={(event) => {
            setCode(event.target.value);
            if (event.target.value.trim()) setGroup('all');
          }} />
        </label>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">
          Nhóm
          <select value={group} onChange={(event) => selectGroup(event.target.value)} className="min-h-11 min-w-0 rounded-[var(--radius-md)] border border-input bg-surface px-3 text-base font-normal">
            {DEAL_FILTER_ORDER.map((option) => (
              <option key={option} value={option}>{option === 'all' ? 'Tất cả nhóm' : DEAL_FILTER_LABELS[option]}</option>
            ))}
          </select>
        </label>
        <Button variant="outline" className="justify-self-start" disabled={!code && group === 'all'} onClick={() => {
          setCode('');
          setAppliedCode('');
          setGroup('all');
          codeInput.current?.focus();
        }}>Xóa lọc</Button>
      </div>
      {trimmedCode === appliedCode
        ? <DealResults key={JSON.stringify([appliedCode, group])} code={appliedCode} group={group} />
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

function DealResults({ code, group }: { code: string; group: DealFilter }) {
  const [page, setPage] = React.useState(1);
  const query = new URLSearchParams({ page: String(page) });
  if (code) query.set('clusterCode', code);
  if (group !== 'all') query.set('group', group);
  const url = `/api/news/deals?${query}`;
  const results = useResource(url, () => apiEnvelope<NewsDealsResponse>(url));
  if (results.status === 'loading') return <DealsLoading />;
  if (results.status === 'error') {
    return <div className="mt-4"><ErrorCallout message="Không tải được danh sách deal." onRetry={results.reload} /></div>;
  }

  const { data, pagination, lastSyncedAt } = results.data;
  const filterLabel = code ? `Mã cụm ${code}` : DEAL_FILTER_LABELS[group];
  return (
    <div className="mt-4 min-w-0">
      <p role="status" className="mb-2 break-words text-sm text-ink-muted">
        {pagination.total} deal{code || group !== 'all' ? ` · ${filterLabel}` : ''}
      </p>
      {data.length > 0 ? <NewsDealList deals={data} /> : (
        <p className="rounded-[var(--radius-xl)] border border-dashed border-line-strong p-6 text-center text-ink-muted">
          {pagination.total > 0 ? 'Không còn deal ở trang này.' : code || group !== 'all' ? 'Không có deal khớp với bộ lọc.' : 'Chưa có dữ liệu deal.'}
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
