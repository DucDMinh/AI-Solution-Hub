'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Search, X } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { usePicks } from '@/components/layout/picks-provider';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, apiEnvelope } from '@/lib/api-client';
import { detailApiQueryString } from '@/lib/library-query';
import { useResource } from '@/lib/use-resource';
import { DetailActionBar } from './detail-action-bar';
import { DetailHeader } from './detail-header';
import { DetailTabs } from './detail-tabs';

type Detail = { data: SolutionDTO; previousId: string | null; nextId: string | null };

const NAV_LINK = 'flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface px-4 text-sm font-semibold';

/** Bài trước/sau dùng replace: một lần đóng vẫn về màn gốc, không để lại mục lịch sử cho từng bài. */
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
  return <Link href={`/solutions/${encodeURIComponent(id)}${query}`} replace className={NAV_LINK}>{content}</Link>;
}

/** Khung cho lúc tải và lỗi: luôn có nhãn cho dialog và nút đóng, để người dùng không bị kẹt (dưới 700px không có nền mờ, cảm ứng không có Esc). */
function StateShell({ titleId, onClose, children }: { titleId?: string; onClose?: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="sr-only">Chi tiết giải pháp</h2>
        {onClose ? (
          <button type="button" onClick={onClose} aria-label="Đóng" className="ml-auto grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-lav">
            <X aria-hidden="true" className="size-5" />
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải chi tiết" className="flex flex-col gap-4">
      <div className="h-8 w-2/3 animate-pulse rounded bg-lav" />
      <Skeleton className="aspect-video w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  );
}

interface DetailScreenProps {
  id: string;
  /** Ngữ cảnh danh sách (filter, sort, tab) — giữ cho bài trước/sau. Không mang trang. */
  query: string;
  titleId?: string;
  /** Đánh giá chưa lưu được ghi vào đây để bảng hỏi trước khi đóng. */
  dirtyRef?: { current: boolean };
  /** Đóng bảng theo đúng chế độ (X, Esc, nền mờ, "Về Thư viện"). */
  onClose?: () => void;
}

/** Nội dung bảng xem đầy đủ: tải bài, 404, thanh gọn, đầu bài, tab và bài liền kề. */
export function DetailScreen({ id, query, titleId, dirtyRef, onClose }: DetailScreenProps) {
  const url = `/api/solutions/${encodeURIComponent(id)}${detailApiQueryString(query)}`;
  const { order, withEdits } = usePicks();
  const detail = useResource(url, async () => {
    const fetchedBefore = order.current;
    return { ...await apiEnvelope<Detail>(url), fetchedBefore };
  });
  const titleRef = React.useRef<HTMLHeadingElement>(null);

  if (detail.status === 'loading') return <StateShell titleId={titleId} onClose={onClose}><DetailSkeleton /></StateShell>;
  if (detail.status === 'error') {
    if (detail.error instanceof ApiError && detail.error.status === 404) {
      return (
        <StateShell titleId={titleId} onClose={onClose}>
          <EmptyState
            icon={Search}
            headingLevel="h2"
            title="Không tìm thấy giải pháp"
            description="Giải pháp này không tồn tại hoặc đường dẫn đã sai."
            action={onClose ? <button type="button" onClick={onClose} className={NAV_LINK}>Về Thư viện</button> : null}
          />
        </StateShell>
      );
    }
    return <StateShell titleId={titleId} onClose={onClose}><ErrorCallout message="Không tải được chi tiết giải pháp." onRetry={detail.reload} /></StateShell>;
  }

  const { previousId, nextId } = detail.data;
  const solution = withEdits(detail.data.data, detail.data.fetchedBefore);
  return (
    <article key={solution.id} className="flex min-w-0 flex-col text-left [overflow-wrap:anywhere]">
      <DetailActionBar solution={solution} watchRef={titleRef} />
      <DetailHeader solution={solution} titleId={titleId} titleRef={titleRef} onClose={onClose} />
      <DetailTabs solution={solution} dirtyRef={dirtyRef} />
      <nav aria-label="Giải pháp liền kề" className="mt-6 flex flex-wrap justify-between gap-3">
        <Neighbour id={previousId} query={query} direction="previous" />
        <Neighbour id={nextId} query={query} direction="next" />
      </nav>
    </article>
  );
}
