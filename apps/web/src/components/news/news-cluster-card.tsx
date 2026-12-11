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
        'min-w-0 rounded-[var(--radius-xl)] border p-4 text-left transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        selected ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:bg-surface-sage',
      )}
    >
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="min-w-0 break-words text-xs font-semibold text-brand">{cluster.code}</span>
        <time className="text-sm text-ink-muted" dateTime={cluster.updatedOn}>
          {formatNewsDate(cluster.updatedOn)}
        </time>
        {isNew ? <Badge variant="success">Mới</Badge> : null}
      </span>
      <span className="mt-1 block min-w-0 break-words font-semibold">{cluster.title}</span>
      <span className="mt-2 flex min-w-0 flex-wrap gap-2">
        <Badge variant="info">{imageCount} {DEAL_FILTER_LABELS.image}</Badge>
        <Badge variant="info">{chatCount} {DEAL_FILTER_LABELS.chat}</Badge>
      </span>
    </button>
  );
}
