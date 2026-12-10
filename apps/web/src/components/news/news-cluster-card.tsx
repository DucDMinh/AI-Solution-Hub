import * as React from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import type { NewsClusterDTO } from '@aih/contracts';
import { LinkifiedText } from '@/components/common/linkified-text';
import { Button } from '@/components/ui/button';
import { dealText, formatNewsDate } from '@/lib/news-view';

/**
 * Link trong bài tổng hợp đạt vùng chạm 44px dưới lg. Đặt trên wrapper của `LinkifiedText` (đã có
 * `whitespace-pre-wrap`) nên không phải sửa component dùng chung.
 */
const DIGEST_LINK_TOUCH = 'max-lg:[&_a]:inline-flex max-lg:[&_a]:min-h-11 max-lg:[&_a]:min-w-11 max-lg:[&_a]:items-center';

interface NewsClusterCardProps {
  cluster: NewsClusterDTO;
  onOpenDeals: (code: string) => void;
  /** Cụm đầu trang mở sẵn, các cụm khác thu gọn (R-48). */
  defaultOpen: boolean;
}

function SummaryBlock({ label, text }: { label: string; text: string }) {
  return (
    <section className="min-w-0 rounded-[var(--radius-md)] bg-surface-sunken p-3">
      <p className="text-xs font-semibold text-ink-muted">{label}</p>
      <p className="min-w-0 break-words whitespace-pre-line text-sm">{dealText(text)}</p>
    </section>
  );
}

export function NewsClusterCard({ cluster, defaultOpen, onOpenDeals }: NewsClusterCardProps) {
  // Chỉ lấy trạng thái mở lúc mount: tải nền đổi vị trí thẻ không được thu lại thẻ người đọc đang mở.
  const [initiallyOpen] = React.useState(defaultOpen);
  return (
    <details open={initiallyOpen} className="group min-w-0 rounded-[var(--radius-xl)] border border-line bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 break-words text-xs font-semibold text-brand">{cluster.code}</span>
        <span className="text-sm text-ink-muted">{formatNewsDate(cluster.updatedOn)}</span>
        <span className="order-last min-w-0 grow basis-full break-words font-semibold sm:order-none sm:basis-0">{cluster.title}</span>
        <span className="text-sm text-ink-muted">{cluster.deals.length} deal</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="flex min-w-0 flex-col gap-4 border-t border-line p-4">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <SummaryBlock label="Tóm tắt Ảnh (API)" text={cluster.imageSummary} />
          <SummaryBlock label="Tóm tắt Chat & Sub" text={cluster.chatSummary} />
        </div>
        <section className="min-w-0">
          <h2 className="mb-1 font-semibold">Bài tổng hợp chi tiết</h2>
          <LinkifiedText text={cluster.digest} className={`text-sm ${DIGEST_LINK_TOUCH}`} />
        </section>
        <div className="border-t border-line pt-4">
          <Button onClick={() => onOpenDeals(cluster.code)}>
            Xem deal chi tiết <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>
    </details>
  );
}
