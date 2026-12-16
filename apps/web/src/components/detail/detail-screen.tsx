'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { usePicks } from '@/components/layout/picks-provider';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, apiEnvelope } from '@/lib/api-client';
import { detailApiQueryString } from '@/lib/library-query';
import { afterScrolledWrites } from '@/lib/scrolled-solutions';
import { imageUrls } from '@/lib/solution-view';
import { useResource } from '@/lib/use-resource';
import { ContentSections } from './content-sections';
import { DetailActionBar } from './detail-action-bar';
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

/** `query` là ngữ cảnh search + sort của Thư viện, giữ cho prev/next và nút quay lại. */
export function DetailScreen({ id, query }: { id: string; query: string }) {
  const url = `/api/solutions/${encodeURIComponent(id)}${detailApiQueryString(query)}`;
  const { order, withEdits } = usePicks();
  const detail = useResource(url, async () => {
    const fetchedBefore = order.current;
    const pending = new URLSearchParams(detailApiQueryString(query)).has('home') && afterScrolledWrites();
    if (pending) await pending;
    return { ...await apiEnvelope<Detail>(url), fetchedBefore };
  });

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
  const solution = withEdits(detail.data.data, detail.data.fetchedBefore);
  // Thanh nút đứng trước trong DOM (dưới md là hàng dính đầu bài); từ md CSS đặt nó vào cột phải (CR-061).
  return (
    <article className="text-left [overflow-wrap:anywhere] md:grid md:grid-cols-[minmax(0,1fr)_5.5rem] md:gap-x-6">
      <DetailActionBar solution={solution} />
      <div className="min-w-0 md:col-start-1 md:row-start-1">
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
            <EvaluationPanel key={solution.id} solution={solution} />
          </aside>
        </div>
      </div>
    </article>
  );
}
