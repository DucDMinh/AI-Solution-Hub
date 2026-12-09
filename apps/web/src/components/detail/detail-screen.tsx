'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { PickButtons } from '@/components/library/pick-buttons';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, apiEnvelope } from '@/lib/api-client';
import { imageUrls } from '@/lib/solution-view';
import { useResource } from '@/lib/use-resource';
import { ContentSections } from './content-sections';
import { DetailHeader } from './detail-header';
import { EvaluationPanel } from './evaluation-panel';
import { MediaGallery } from './media-gallery';

type Detail = { data: SolutionDTO; previousId: string | null; nextId: string | null };

const NAV_LINK = 'flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface px-4 text-sm font-semibold';

function Neighbour({ id, query, direction }: { id: string | null; query: string; direction: 'previous' | 'next' }) {
  const label = direction === 'previous' ? 'Giải pháp trước' : 'Giải pháp sau';
  const content = (
    <>
      {direction === 'previous' ? <ArrowLeft aria-hidden="true" className="size-4" /> : null}
      {label}
      {direction === 'next' ? <ArrowRight aria-hidden="true" className="size-4" /> : null}
    </>
  );
  if (!id) return <span aria-disabled="true" className={`${NAV_LINK} opacity-50`}>{content}</span>;
  return <Link href={`/solutions/${encodeURIComponent(id)}${query}`} className={NAV_LINK}>{content}</Link>;
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải chi tiết" className="flex flex-col gap-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="aspect-video w-full max-w-3xl" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}

/** URL trang dùng `shortlisted=1`, còn API chỉ nhận `true|false`. */
function apiQuery(query: string): string {
  const params = new URLSearchParams(query);
  if (params.get('shortlisted') !== '1') return query;
  params.set('shortlisted', 'true');
  return `?${params.toString()}`;
}

type LoadedDetail = Detail & { savesBefore: number };
type Saved = { order: number; solution: SolutionDTO };

/**
 * Đánh giá vừa lưu qua PATCH hiện ngay mà không tải lại (tránh nháy skeleton). Nó chỉ đè phần đánh giá,
 * và chỉ lên dữ liệu của request gửi TRƯỚC khi PATCH xong: request gửi sau (vd làm mới sau đồng bộ)
 * đã chứa nó, nên không bị che.
 */
function withSaved({ data, savesBefore }: LoadedDetail, saved: Saved | undefined): SolutionDTO {
  if (saved?.solution.id !== data.id || savesBefore >= saved.order) return data;
  return { ...data, feasibility: saved.solution.feasibility, internalNote: saved.solution.internalNote };
}

function useDetail(url: string) {
  const saveCount = React.useRef(0);
  const [saved, setSaved] = React.useState<Saved>();
  const detail = useResource(url, async (): Promise<LoadedDetail> => {
    const savesBefore = saveCount.current;
    return { ...(await apiEnvelope<Detail>(url)), savesBefore };
  });
  const onSaved = React.useCallback((solution: SolutionDTO) => {
    saveCount.current += 1;
    setSaved({ order: saveCount.current, solution });
  }, []);
  return { detail, saved, onSaved };
}

/** `query` là ngữ cảnh search + sort của Thư viện, giữ cho prev/next và nút quay lại. */
export function DetailScreen({ id, query }: { id: string; query: string }) {
  const url = `/api/solutions/${encodeURIComponent(id)}${apiQuery(query)}`;
  const { detail, saved, onSaved } = useDetail(url);

  if (detail.status === 'loading') return <DetailSkeleton />;
  if (detail.status === 'error') {
    if (detail.error instanceof ApiError && detail.error.status === 404) {
      return (
        <EmptyState
          icon={Search}
          headingLevel="h1"
          title="Không tìm thấy giải pháp"
          description="Giải pháp này không tồn tại hoặc đường dẫn đã sai."
          action={<Link href="/" className={NAV_LINK}>Về Thư viện</Link>}
        />
      );
    }
    return <ErrorCallout message="Không tải được chi tiết giải pháp." onRetry={detail.reload} />;
  }

  const { previousId, nextId } = detail.data;
  const solution = withSaved(detail.data, saved);
  return (
    <article>
      <DetailHeader solution={solution} backHref={`/${query}`} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.68fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <MediaGallery key={solution.id} images={imageUrls(solution)} title={solution.title} />
          <ContentSections solution={solution} />
          <nav aria-label="Giải pháp liền kề" className="flex flex-wrap justify-between gap-3">
            <Neighbour id={previousId} query={query} direction="previous" />
            <Neighbour id={nextId} query={query} direction="next" />
          </nav>
        </div>
        <aside className="flex min-w-0 flex-col gap-4 lg:self-start">
          <Card className="flex flex-col gap-3 p-4">
            <h2 className="font-bold">Hành động</h2>
            <PickButtons id={solution.id} title={solution.title} only="compare" showLabel />
            <p className="text-xs text-ink-muted">Lựa chọn so sánh chỉ giữ trong phiên này.</p>
          </Card>
          <EvaluationPanel key={solution.id} solution={solution} onSaved={onSaved} />
        </aside>
      </div>
    </article>
  );
}
