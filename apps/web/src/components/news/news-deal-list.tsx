import * as React from 'react';
import type { NewsDealDetailDTO, NewsDealDTO } from '@aih/contracts';
import { ExternalLink } from '@/components/common/external-link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DEAL_FILTER_LABELS, dealText, formatNewsDate } from '@/lib/news-view';

/** Reuse the shared URL check for links originating in the Sheet. */
function DealLink({ deal }: { deal: NewsDealDTO }) {
  if (deal.linkUrl === null) return <span>{dealText(deal.linkLabel)}</span>;
  return (
    <ExternalLink href={deal.linkUrl} className="max-lg:inline-flex max-lg:min-h-11 max-lg:min-w-11 max-lg:items-center">
      {deal.linkLabel.trim() !== '' ? deal.linkLabel : deal.linkUrl}
    </ExternalLink>
  );
}

function DealPrices({ deal }: { deal: NewsDealDTO }) {
  return (
    <dl className="min-w-0 break-words tabular-nums sm:text-right">
      <dt className="sr-only">Giá gốc</dt>
      <dd className="text-xs text-ink-muted line-through">{dealText(deal.originalPrice)}</dd>
      <dt className="sr-only">Giá sau giảm</dt>
      <dd className="font-semibold text-brand">{dealText(deal.dealPrice)}</dd>
      <dt className="sr-only">Mức tiết kiệm</dt>
      <dd className="text-xs font-medium text-brand">Tiết kiệm {dealText(deal.saving)}</dd>
    </dl>
  );
}

export interface NewsDealCardProps {
  deal: NewsDealDTO;
  /**
   * Mã cụm của deal — chỉ tab Deal truyền (kèm badge nhóm + ngày ở hàng meta).
   * Panel cụm không truyền: heading nhóm đã nêu rõ nhóm và cụm.
   */
  clusterCode?: string;
  /**
   * Nút "Xem deal" — chỉ panel cụm truyền; tab Deal không truyền để không có
   * vòng "Xem deal" trong chính tab đang xem. Badge saving đi cùng cùng chế độ này.
   */
  onViewDeal?: (deal: NewsDealDTO) => void;
}

/** Card deal dùng chung: tab Deal (qua `NewsDealList`) và panel cụm đang chọn. */
export function NewsDealCard({ deal, clusterCode, onViewDeal }: NewsDealCardProps) {
  const panelMode = onViewDeal !== undefined;
  return (
    <li className="min-w-0 rounded-[var(--radius-lg)] border border-line bg-surface p-4">
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)] sm:items-start">
        <div className="min-w-0">
          {clusterCode !== undefined ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-ink-muted">
              <Badge variant="info">{DEAL_FILTER_LABELS[deal.group]}</Badge>
              <span className="min-w-0 break-words font-semibold text-ink">{clusterCode}</span>
              <time dateTime={deal.updatedOn}>{formatNewsDate(deal.updatedOn)}</time>
            </div>
          ) : null}
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <p className="min-w-0 break-words font-semibold">{dealText(deal.name)}</p>
            {/* Badge saving chỉ ở card panel (variant `info` sẵn có); tab Deal giữ dòng "Tiết kiệm …" cạnh giá. */}
            {panelMode ? (
              <Badge variant="info" className="min-w-0 max-w-full [overflow-wrap:anywhere]">{dealText(deal.saving)}</Badge>
            ) : null}
          </div>
          <p className="min-w-0 break-words text-sm text-ink-muted">{dealText(deal.provider)}</p>
        </div>
        <DealPrices deal={deal} />
      </div>
      <div className="mt-3 grid min-w-0 gap-3 border-t border-line pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,12rem)] lg:items-center">
        <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-ink-muted">Cách nhận</dt>
            <dd className="break-words">{dealText(deal.howTo)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-ink-muted">Điều kiện &amp; hạn dùng</dt>
            <dd className="break-words">{dealText(deal.conditions)}</dd>
          </div>
        </dl>
        <div className="min-w-0 break-words text-sm lg:justify-self-end">
          <DealLink deal={deal} />
        </div>
      </div>
      {onViewDeal ? (
        <div className="mt-3 border-t border-line pt-3">
          <Button onClick={() => onViewDeal(deal)}>Xem deal</Button>
        </div>
      ) : null}
    </li>
  );
}

export function NewsDealList({ deals }: { deals: NewsDealDetailDTO[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {deals.map((deal) => (
        <NewsDealCard key={deal.position} deal={deal} clusterCode={deal.clusterCode} />
      ))}
    </ul>
  );
}
