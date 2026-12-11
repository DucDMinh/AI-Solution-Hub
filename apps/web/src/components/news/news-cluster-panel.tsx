import * as React from 'react';
import type { NewsClusterDTO, NewsDealDTO } from '@aih/contracts';
import { LinkifiedText } from '@/components/common/linkified-text';
import { NewsDealCard } from './news-deal-list';
import {
  CLUSTER_GROUP_HEADINGS,
  DEAL_FILTER_LABELS,
  NEWS_GROUP_ORDER,
  countClusterDeals,
  dealText,
  formatNewsDate,
} from '@/lib/news-view';

/**
 * Link trong bài tổng hợp đạt vùng chạm 44px dưới lg. Đặt trên wrapper của `LinkifiedText` (đã có
 * `whitespace-pre-wrap`) nên không phải sửa component dùng chung.
 */
const DIGEST_LINK_TOUCH = 'max-lg:[&_a]:inline-flex max-lg:[&_a]:min-h-11 max-lg:[&_a]:min-w-11 max-lg:[&_a]:items-center';

function SummaryBlock({ label, text }: { label: string; text: string }) {
  return (
    <section className="min-w-0 rounded-[var(--radius-md)] bg-surface-sunken p-3">
      <p className="text-xs font-semibold text-ink-muted">{label}</p>
      <p className="min-w-0 break-words whitespace-pre-line text-sm">{dealText(text)}</p>
    </section>
  );
}

interface NewsClusterPanelProps {
  cluster: NewsClusterDTO;
  /** Nhận deal được bấm (cấp cụm do panel tự ghép mã cụm) để mở đúng một deal ở tab Deal. */
  onViewDeal: (deal: NewsDealDTO) => void;
}

/** Panel cột phải: cụm đang chọn với tóm tắt, bài tổng hợp và hai nhóm deal (R-48, CR-047). */
export function NewsClusterPanel({ cluster, onViewDeal }: NewsClusterPanelProps) {
  const imageCount = countClusterDeals(cluster, 'image');
  const chatCount = countClusterDeals(cluster, 'chat');
  return (
    <section aria-label={`Cụm tin ${cluster.code}`} className="min-w-0 rounded-[var(--radius-xl)] border border-line bg-surface p-4">
      <header className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 break-words text-xs font-semibold text-brand">{cluster.code}</span>
          <time className="text-sm text-ink-muted" dateTime={cluster.updatedOn}>
            {formatNewsDate(cluster.updatedOn)}
          </time>
          <span className="text-sm text-ink-muted">{cluster.deals.length} deal</span>
        </div>
        <h2 className="mt-1 min-w-0 break-words font-semibold">{cluster.title}</h2>
      </header>
      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
        <SummaryBlock label={`Tóm tắt ${DEAL_FILTER_LABELS.image} · ${imageCount} deal`} text={cluster.imageSummary} />
        <SummaryBlock label={`Tóm tắt ${DEAL_FILTER_LABELS.chat} · ${chatCount} deal`} text={cluster.chatSummary} />
      </div>
      <section className="mt-4 min-w-0">
        <h3 className="mb-1 font-semibold">Bài tổng hợp chi tiết</h3>
        <LinkifiedText text={cluster.digest} className={`text-sm ${DIGEST_LINK_TOUCH}`} />
      </section>
      <div className="mt-4 flex min-w-0 flex-col gap-5 border-t border-line pt-4">
        {NEWS_GROUP_ORDER.map((group) => {
          const deals = cluster.deals.filter((deal) => deal.group === group);
          return (
            <div key={group} className="min-w-0">
              {/* Heading hiện cả khi nhóm 0 deal (R-48 "chia thành hai nhóm có tiêu đề và số deal"). */}
              <h3 className="min-w-0 break-words font-semibold">
                {CLUSTER_GROUP_HEADINGS[group]}{' '}
                <span className="text-sm font-normal text-ink-muted">({deals.length} deal)</span>
              </h3>
              <ul className="mt-2 flex flex-col gap-3">
                {deals.map((deal) => (
                  <NewsDealCard key={deal.position} deal={deal} onViewDeal={onViewDeal} />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
