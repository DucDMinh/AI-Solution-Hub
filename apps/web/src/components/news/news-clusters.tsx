'use client';

import * as React from 'react';
import type { NewsClusterDTO, NewsClustersResponse, NewsDealDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { formatVnDateTime } from '@/components/sync/sync-status-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apiEnvelope } from '@/lib/api-client';
import { CLUSTER_PAGE_SIZE, clusterListState } from '@/lib/news-view';
import { useResource } from '@/lib/use-resource';
import { NewsClusterCard } from './news-cluster-card';
import { NewsClusterPanel } from './news-cluster-panel';

type ClustersResource = ReturnType<typeof useResource<NewsClustersResponse>>;

const EMPTY_MESSAGE = 'Chưa có dữ liệu Cụm tin. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.';
const BEYOND_MESSAGE = 'Không còn cụm tin ở trang này.';
/** Identity ổn định khi đang tải để effect pin selection không chạy lại mỗi render. */
const EMPTY_CLUSTERS: NewsClusterDTO[] = [];

const loadClusters = (page: number) =>
  apiEnvelope<NewsClustersResponse>(`/api/news/clusters?page=${page}&pageSize=${CLUSTER_PAGE_SIZE}`);

/**
 * Tab Cụm tin: tự tải theo trang, lỗi và trạng thái riêng, không dùng chung với hai tab giá.
 * `onViewDeal` mở đúng một deal ở tab Deal (mã cụm + position, CR-047).
 */
export function NewsClusters({ onViewDeal }: { onViewDeal: (code: string, position: number) => void }) {
  const [page, setPage] = React.useState(1);
  const clusters = useResource(`news-clusters:${page}`, () => loadClusters(page));
  const [pickedCode, setPickedCode] = React.useState<string | null>(null);
  const data = clusters.status === 'ready' ? clusters.data.data : EMPTY_CLUSTERS;
  // Derive từ dữ liệu trang: cụm chọn còn trong trang thì giữ, không còn thì về cụm đầu trang.
  const selectedCode = (pickedCode !== null && data.some((cluster) => cluster.code === pickedCode)
    ? pickedCode
    : data[0]?.code) ?? null;
  // Cố định lựa chọn khi dữ liệu đổi: cụm đầu trang được "chọn sẵn" thành trạng thái thật, để tải
  // nền cùng trang (kể cả cụm mới nhảy lên đầu) không đá selection. Functional update theo `data`
  // để không ghi đè lựa chọn mới hơn nếu người dùng vừa bấm card trước khi effect chạy (race).
  React.useEffect(() => {
    setPickedCode((current) => {
      if (current !== null && data.some((cluster) => cluster.code === current)) return current;
      return data[0]?.code ?? current;
    });
  }, [data]);

  return (
    <ClustersBody
      resource={clusters}
      page={page}
      onPage={setPage}
      selectedCode={selectedCode}
      onSelect={setPickedCode}
      onViewDeal={onViewDeal}
    />
  );
}

interface ClustersBodyProps {
  resource: ClustersResource;
  page: number;
  onPage: (page: number) => void;
  selectedCode: string | null;
  onSelect: (code: string) => void;
  onViewDeal: (code: string, position: number) => void;
}

function ClustersBody({ resource, page, onPage, selectedCode, onSelect, onViewDeal }: ClustersBodyProps) {
  if (resource.status === 'loading') return <ClustersLoading />;
  if (resource.status === 'error') {
    return <ClustersError page={page} onRetry={resource.reload} onFirstPage={() => onPage(1)} />;
  }
  const { data, pagination, lastSyncedAt } = resource.data;
  const state = clusterListState(data, pagination.total);
  if (state === 'empty') return <EmptyNote message={EMPTY_MESSAGE} />;
  if (state === 'beyond') return <BeyondPage page={page} onFirstPage={() => onPage(1)} />;
  const selected = data.find((cluster) => cluster.code === selectedCode) ?? data[0]!;
  return (
    <>
      <div className="grid min-w-0 items-start gap-3.5 min-[1101px]:grid-cols-[270px_minmax(0,1fr)]">
        <section className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-[1.125rem] shadow-sm">
          <header className="flex min-h-10 flex-wrap items-center justify-between gap-2">
            <h2 className="min-w-0 break-words border-l-4 border-brand pl-[0.5625rem] text-[0.9375rem] leading-tight font-bold">Danh sách cụm tin</h2>
            <Badge variant="success" className="rounded-full font-medium">{pagination.total} cụm</Badge>
          </header>
          <div className="grid min-w-0 gap-2.5">
            {data.map((cluster, index) => (
              <NewsClusterCard
                key={cluster.code}
                cluster={cluster}
                selected={cluster.code === selected.code}
                isNew={page === 1 && index === 0}
                onSelect={onSelect}
              />
            ))}
          </div>
        </section>
        <NewsClusterPanel
          cluster={selected}
          onViewDeal={(deal: NewsDealDTO) => onViewDeal(selected.code, deal.position)}
        />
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
  return <p className="rounded-[var(--radius-lg)] border-[1.5px] border-dashed border-line-strong bg-surface px-[1.125rem] py-8 text-center text-ink-muted">{message}</p>;
}

function BeyondPage({ page, onFirstPage }: { page: number; onFirstPage: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-lg)] border-[1.5px] border-dashed border-line-strong bg-surface px-[1.125rem] py-8 text-center">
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
