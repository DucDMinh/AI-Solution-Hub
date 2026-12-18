import * as React from 'react';
import type { NewsClusterDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { DEAL_FILTER_LABELS, countClusterDeals, formatNewsDate } from '@/lib/news-view';

interface NewsClusterCardProps {
  cluster: NewsClusterDTO;
  /** Card đang chọn nổi bật bằng viền/nền `--brand` + `aria-pressed` (không truyền đạt chỉ bằng màu). */
  selected: boolean;
  /** Cụm mới nhất toàn cục — chỉ cụm đầu trang 1 (R-48). */
  isNew: boolean;
  onSelect: (code: string) => void;
}

/** Card một cụm trong cột trái: nút bấm chọn cụm để hiển thị ở panel phải, không tải lại trang. */
export function NewsClusterCard({ cluster, selected, isNew, onSelect }: NewsClusterCardProps) {
  const imageCount = countClusterDeals(cluster, 'image');
  const chatCount = countClusterDeals(cluster, 'chat');
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(cluster.code)}
      className={cn(
        'relative min-h-11 min-w-0 rounded-[var(--radius-md)] border px-2.5 py-2.5 text-left transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:py-2',
        selected
          ? 'border-brand bg-surface-sage before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1 before:rounded-l-[var(--radius-sm)] before:bg-brand'
          : 'border-line-strong bg-surface hover:bg-surface-sunken',
      )}
    >
      <span className="flex min-w-0 items-start justify-between gap-2 text-sm text-ink-muted">
        <span className="min-w-0 break-words">
          <span>{cluster.code}</span>{' '}<span aria-hidden="true">·</span>{' '}
          <time className="whitespace-nowrap" dateTime={cluster.updatedOn}>{formatNewsDate(cluster.updatedOn)}</time>
        </span>
        {isNew ? <Badge variant="success" className="shrink-0 rounded-full font-medium">Mới</Badge> : null}
      </span>
      <span className={cn('mt-1 block min-w-0 break-words text-sm font-semibold lg:text-[0.8125rem] lg:leading-snug lg:tracking-tight', selected && 'text-brand')}>
        {cluster.title}
      </span>
      <span className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
        <Badge variant="secondary" className={cn('rounded-full font-medium', !selected && 'bg-lav-2 text-brand-ink')}>
          {imageCount} {DEAL_FILTER_LABELS.image}
        </Badge>
        <Badge variant="secondary" className={cn('rounded-full font-medium', !selected && 'bg-lav-2 text-brand-ink')}>
          {chatCount} {DEAL_FILTER_LABELS.chat}
        </Badge>
      </span>
    </button>
  );
}
