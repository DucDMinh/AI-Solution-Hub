import * as React from 'react';
import { ImageIcon, MessageSquare } from 'lucide-react';
import type { NewsClusterDTO, NewsDealDTO, NewsGroupKey } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { CLUSTER_GROUP_HEADINGS, DEAL_FILTER_LABELS, NEWS_GROUP_ORDER, dealText, formatNewsDate } from '@/lib/news-view';
import { NewsClusterDealCard } from './news-cluster-deal-card';

const GROUP_ICONS = { image: ImageIcon, chat: MessageSquare };
const BULLET_PREFIX = /^[•*-]\s+/;

function SummaryText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 0 && lines.every((line) => BULLET_PREFIX.test(line))) {
    return (
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-snug marker:text-ink-faint">
        {lines.map((line, index) => <li key={index} className="break-words">{line.replace(BULLET_PREFIX, '')}</li>)}
      </ul>
    );
  }
  return <p className="mt-1 min-w-0 break-words whitespace-pre-line text-xs leading-snug">{dealText(text)}</p>;
}

function SummaryBlock({ group, count, text }: { group: NewsGroupKey; count: number; text: string }) {
  const Icon = GROUP_ICONS[group];
  return (
    <section className="min-w-0 rounded-[var(--radius-md)] bg-surface-sunken p-2.5">
      <h3 className="flex items-start gap-2 text-sm leading-snug font-semibold">
        <Icon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-brand" />
        <span>Tóm tắt {DEAL_FILTER_LABELS[group]} <span className="text-ink-muted">· {count} deal</span></span>
      </h3>
      <SummaryText text={text} />
    </section>
  );
}

function DealGroup({ group, deals, onViewDeal }: {
  group: NewsGroupKey;
  deals: NewsDealDTO[];
  onViewDeal: (deal: NewsDealDTO) => void;
}) {
  const Icon = GROUP_ICONS[group];
  return (
    <section className="min-w-0">
      <header className="mb-2 flex min-w-0 items-start justify-between gap-2 text-ink-muted">
        <h3 className="flex min-w-0 items-start gap-2 text-xs font-medium tracking-wide uppercase">
          <Icon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            <span aria-hidden="true">Nhóm {group === 'image' ? 1 : 2}: </span>{CLUSTER_GROUP_HEADINGS[group]}
          </span>
        </h3>
        <span className="shrink-0 text-xs">{deals.length} deal</span>
      </header>
      <ul className="grid min-w-0 gap-2">
        {deals.map((deal) => <NewsClusterDealCard key={deal.position} deal={deal} onViewDeal={onViewDeal} />)}
      </ul>
    </section>
  );
}

export function NewsClusterPanel({ cluster, onViewDeal }: {
  cluster: NewsClusterDTO;
  onViewDeal: (deal: NewsDealDTO) => void;
}) {
  const imageDeals = cluster.deals.filter((deal) => deal.group === 'image');
  const chatDeals = cluster.deals.filter((deal) => deal.group === 'chat');
  return (
    <section aria-label={`Cụm tin ${cluster.code}`} className="@container/panel min-w-0 rounded-[var(--radius-md)] border border-line-strong bg-surface shadow-xs">
      <header className="flex min-h-10 min-w-0 flex-wrap items-center justify-between gap-2 border-b border-line-strong px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <Badge variant="outline" className="min-w-0 break-words rounded-full font-medium text-ink">{cluster.code}</Badge>
          <span aria-hidden="true" className="text-ink-muted">·</span>
          <time className="text-sm whitespace-nowrap text-ink-muted" dateTime={cluster.updatedOn}>{formatNewsDate(cluster.updatedOn)}</time>
          <span aria-hidden="true" className="text-ink-muted">·</span>
          <h2 className="min-w-0 break-words text-base font-semibold">{cluster.title}</h2>
        </div>
        <Badge variant="success" className="ml-auto shrink-0 rounded-full font-medium">{cluster.deals.length} deal</Badge>
      </header>
      <div className="grid min-w-0 gap-3 px-3 py-3 @min-[29rem]/panel:grid-cols-2">
        <SummaryBlock group="image" count={imageDeals.length} text={cluster.imageSummary} />
        <SummaryBlock group="chat" count={chatDeals.length} text={cluster.chatSummary} />
      </div>
      <div className="grid min-w-0 gap-4 rounded-b-[var(--radius-md)] border-t border-line bg-surface-muted px-3 pt-4 pb-3 @min-[43rem]/panel:grid-cols-2">
        {NEWS_GROUP_ORDER.map((group) => (
          <DealGroup key={group} group={group} deals={group === 'image' ? imageDeals : chatDeals} onViewDeal={onViewDeal} />
        ))}
      </div>
    </section>
  );
}
