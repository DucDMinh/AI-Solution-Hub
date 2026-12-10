'use client';

import * as React from 'react';
import type { NewsClustersResponse } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { formatVnDateTime } from '@/components/sync/sync-status-data';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apiEnvelope } from '@/lib/api-client';
import { CLUSTER_PAGE_SIZE, clusterListState } from '@/lib/news-view';
import { useResource } from '@/lib/use-resource';
import { NewsClusterCard } from './news-cluster-card';

type ClustersResource = ReturnType<typeof useResource<NewsClustersResponse>>;

const EMPTY_MESSAGE = 'Chưa có dữ liệu Cụm tin. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.';
const BEYOND_MESSAGE = 'Không còn cụm tin ở trang này.';

const loadClusters = (page: number) =>
  apiEnvelope<NewsClustersResponse>(`/api/news/clusters?page=${page}&pageSize=${CLUSTER_PAGE_SIZE}`);

/** Tab Cụm tin: tự tải theo trang, lỗi và trạng thái riêng, không dùng chung với hai tab giá. */
export function NewsClusters({ onOpenDeals }: { onOpenDeals: (code: string) => void }) {
  const [page, setPage] = React.useState(1);
  const clusters = useResource(`news-clusters:${page}`, () => loadClusters(page));
  return <ClustersBody resource={clusters} page={page} onPage={setPage} onOpenDeals={onOpenDeals} />;
}

interface ClustersBodyProps {
  resource: ClustersResource;
  page: number;
  onPage: (page: number) => void;
  onOpenDeals: (code: string) => void;
}

function ClustersBody({ resource, page, onPage, onOpenDeals }: ClustersBodyProps) {
  if (resource.status === 'loading') return <ClustersLoading />;
  if (resource.status === 'error') {
    return <ClustersError page={page} onRetry={resource.reload} onFirstPage={() => onPage(1)} />;
  }
  const { data, pagination, lastSyncedAt } = resource.data;
  const state = clusterListState(data, pagination.total);
  if (state === 'empty') return <EmptyNote message={EMPTY_MESSAGE} />;
  if (state === 'beyond') return <BeyondPage page={page} onFirstPage={() => onPage(1)} />;
  return (
    <>
      <div className="flex flex-col gap-3">
        {data.map((cluster, index) => (
          <NewsClusterCard key={cluster.code} cluster={cluster} defaultOpen={index === 0} onOpenDeals={onOpenDeals} />
        ))}
      </div>
      <PageNav page={page} totalPages={pagination.totalPages} onPage={onPage} />
      {lastSyncedAt ? <p className="mt-4 text-sm text-ink-muted">Đồng bộ lần cuối: {formatVnDateTime(lastSyncedAt)}</p> : null}
    </>
  );
}

/** Lỗi ở trang 2 trở đi có thêm đường về trang đầu, không chỉ Thử lại. */
function ClustersError({ page, onRetry, onFirstPage }: { page: number; onRetry: () => void; onFirstPage: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <ErrorCallout message="Không tải được Cụm tin." onRetry={onRetry} />
      {page > 1 ? (
        <Button variant="outline" onClick={onFirstPage}>
          Về trang đầu
        </Button>
      ) : null}
    </div>
  );
}

function ClustersLoading() {
  return (
    <div aria-busy="true" aria-label="Cụm tin" className="flex flex-col gap-2">
      {[0, 1, 2].map((row) => (
        <Skeleton key={row} className="h-11 w-full" />
      ))}
    </div>
  );
}

function EmptyNote({ message }: { message: string }) {
  return <p className="rounded-[var(--radius-xl)] border border-dashed border-line-strong p-6 text-center text-ink-muted">{message}</p>;
}

function BeyondPage({ page, onFirstPage }: { page: number; onFirstPage: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-xl)] border border-dashed border-line-strong p-6 text-center">
      <p className="text-ink-muted">{BEYOND_MESSAGE}</p>
      {page > 1 ? (
        <Button variant="outline" onClick={onFirstPage}>
          Về trang đầu
        </Button>
      ) : null}
    </div>
  );
}

/** "Mới hơn" là trang nhỏ hơn (cụm mới nhất ở trang 1); "Cũ hơn" là trang lớn hơn. */
function PageNav({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) {
  return (
    <nav aria-label="Phân trang Cụm tin" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <Button variant="outline" className="min-w-11" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Mới hơn
      </Button>
      <span className="text-sm text-ink-muted">Trang {page} / {Math.max(totalPages, 1)}</span>
      <Button variant="outline" className="min-w-11" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        Cũ hơn
      </Button>
    </nav>
  );
}
