import * as React from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { NewsDealDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { dealText } from '@/lib/news-view';

const PERCENT_SAVING = /^-?\d+(?:[.,]\d+)?\s*%$/;
const SAVING_BADGE = 'min-w-0 max-w-full [overflow-wrap:anywhere] font-medium';

function ClusterDealPrices({ deal }: { deal: NewsDealDTO }) {
  const previous = deal.originalPrice.trim();
  const reduced = deal.dealPrice.trim();
  const saving = deal.saving.trim();
  return (
    <div className="min-w-0 break-words text-xs tabular-nums @min-[16rem]/deal:text-right">
      <p>
        {previous && <><span className="sr-only">Giá gốc </span><span>{previous}</span></>}
        {previous && reduced && <span aria-hidden="true"> → </span>}
        {reduced && <><span className="sr-only">Giá sau giảm </span><strong className="font-semibold">{reduced}</strong></>}
      </p>
      {PERCENT_SAVING.test(saving) && (
        <Badge variant="success" className={`mt-0.5 ${SAVING_BADGE}`}>
          Tiết kiệm {saving.replace(/^-/, '')}
        </Badge>
      )}
    </div>
  );
}

function DealDescription({ deal }: { deal: NewsDealDTO }) {
  const provider = deal.provider.trim();
  const description = [
    deal.conditions.trim(),
    deal.howTo.trim(),
    deal.name.toLowerCase().includes(provider.toLowerCase()) ? '' : provider,
  ].filter(Boolean);
  if (description.length === 0) return null;
  return (
    <p className="mt-0.5 min-w-0 break-words text-xs @min-[23rem]/deal:truncate" title={description.join(' · ')}>
      {description.map((line, index) => (
        <React.Fragment key={index}>
          {index > 0 && <span aria-hidden="true"> · </span>}<span>{line}</span>
        </React.Fragment>
      ))}
    </p>
  );
}

export function NewsClusterDealCard({ deal, onViewDeal }: {
  deal: NewsDealDTO;
  onViewDeal: (deal: NewsDealDTO) => void;
}) {
  const saving = deal.saving.trim();
  return (
    <li className="@container/deal min-w-0 rounded-[var(--radius-md)] border border-line-strong bg-surface p-2 shadow-xs">
      <div className="grid min-w-0 items-center gap-x-2 gap-y-1 @min-[16rem]/deal:grid-cols-[minmax(0,1fr)_auto] @min-[23rem]/deal:grid-cols-[minmax(0,1fr)_fit-content(30%)_auto]">
        <div className="min-w-0 @min-[16rem]/deal:col-span-2 @min-[23rem]/deal:col-span-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <p className="min-w-0 break-words text-sm leading-snug font-semibold @min-[23rem]/deal:text-[0.8125rem] @min-[23rem]/deal:tracking-tight">{dealText(deal.name)}</p>
            {saving && <Badge variant="secondary" className={SAVING_BADGE}>{saving}</Badge>}
          </div>
          <DealDescription deal={deal} />
        </div>
        <ClusterDealPrices deal={deal} />
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-self-start gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-1.5 text-xs font-medium whitespace-nowrap shadow-xs transition-colors hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none @min-[16rem]/deal:justify-self-end lg:pointer-fine:min-h-[1.625rem]"
          onClick={() => onViewDeal(deal)}
        >
          Xem deal <ArrowUpRight aria-hidden="true" className="size-3" />
        </button>
      </div>
    </li>
  );
}
