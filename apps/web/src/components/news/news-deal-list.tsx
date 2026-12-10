import * as React from 'react';
import type { NewsDealDTO } from '@aih/contracts';
import { ExternalLink } from '@/components/common/external-link';
import { Badge } from '@/components/ui/badge';
import { DEAL_FILTER_LABELS, dealText, filterDeals, type DealFilter } from '@/lib/news-view';

/** Link deal đạt vùng chạm 44x44px dưới lg (responsive-web); từ lg trở lên giữ dạng chữ gọn. */
const LINK_TOUCH = 'max-lg:inline-flex max-lg:min-h-11 max-lg:min-w-11 max-lg:items-center';

interface DealField {
  label: string;
  read: (deal: NewsDealDTO) => string;
}

const DEAL_FIELDS: DealField[] = [
  { label: 'Giá gốc', read: (deal) => deal.originalPrice },
  { label: 'Giá sau giảm', read: (deal) => deal.dealPrice },
  { label: '% tiết kiệm', read: (deal) => deal.saving },
  { label: 'Cách nhận', read: (deal) => deal.howTo },
  { label: 'Điều kiện & hạn dùng', read: (deal) => deal.conditions },
];

/** Link deal (R-49): URL không an toàn thì `ExternalLink` chỉ giữ chữ; không có URL thì hiện nhãn hoặc `—`. */
function DealLink({ deal }: { deal: NewsDealDTO }) {
  if (deal.linkUrl === null) return <span>{dealText(deal.linkLabel)}</span>;
  const label = deal.linkLabel.trim() !== '' ? deal.linkLabel : deal.linkUrl;
  return <ExternalLink href={deal.linkUrl} className={LINK_TOUCH}>{label}</ExternalLink>;
}

function DealItem({ deal }: { deal: NewsDealDTO }) {
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-[var(--radius-lg)] border border-line bg-surface p-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Badge variant="info">{DEAL_FILTER_LABELS[deal.group]}</Badge>
        <span className="min-w-0 break-words text-sm font-semibold">{dealText(deal.provider)}</span>
      </div>
      <p className="min-w-0 break-words text-sm">{dealText(deal.name)}</p>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
        {DEAL_FIELDS.map((field) => (
          <div key={field.label} className="min-w-0">
            <dt className="text-xs text-ink-muted">{field.label}</dt>
            <dd className="min-w-0 break-words tabular-nums">{dealText(field.read(deal))}</dd>
          </div>
        ))}
      </dl>
      <div className="min-w-0 break-words text-sm">
        <DealLink deal={deal} />
      </div>
    </li>
  );
}

/** Danh sách deal của một cụm sau khi lọc; số deal ở đầu cụm không đổi theo bộ lọc (R-48). */
export function NewsDealList({ deals, filter }: { deals: NewsDealDTO[]; filter: DealFilter }) {
  if (deals.length === 0) return <p className="text-sm text-ink-muted">Cụm này chưa có deal.</p>;
  const shown = filterDeals(deals, filter);
  if (shown.length === 0) {
    return <p className="text-sm text-ink-muted">Cụm này không có deal thuộc nhóm {DEAL_FILTER_LABELS[filter]}.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {shown.map((deal) => (
        <DealItem key={deal.position} deal={deal} />
      ))}
    </ul>
  );
}
