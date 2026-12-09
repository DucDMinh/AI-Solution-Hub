'use client';

import * as React from 'react';
import { Bookmark, Columns2, Folder } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { cn } from '@/lib/utils';

const TOGGLE = 'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border px-2 text-sm';

type PickKind = 'shortlist' | 'compare';

interface PickButtonsProps {
  id: string;
  title: string;
  showLabel?: boolean;
  only?: PickKind;
  /** Thêm nút Portfolio (chỉ thẻ giải pháp dùng); bị bỏ qua khi có `only`. */
  portfolioEligible?: boolean;
}

/** `only` để trang chi tiết tách hai nút: shortlist ở header (R-24), so sánh ở rail. Bỏ trống = cả hai. */
export function PickButtons({ id, title, showLabel = false, only, portfolioEligible = false }: PickButtonsProps) {
  const picks = usePicks();
  const byKind = {
    shortlist: { icon: Bookmark, name: 'Shortlist', pressed: picks.shortlist.has(id), toggle: picks.toggleShortlist, disabled: !picks.ready },
    compare: { icon: Columns2, name: 'So sánh', pressed: picks.compare.has(id), toggle: picks.toggleCompare, disabled: false },
  };
  const portfolio = { icon: Folder, name: 'Portfolio', pressed: picks.portfolio.includes(id), toggle: picks.togglePortfolio, disabled: !picks.portfolioReady };
  const cardButtons = [byKind.shortlist, byKind.compare, ...(portfolioEligible ? [portfolio] : [])];
  const buttons = only ? [byKind[only]] : cardButtons;
  return (
    <div className="flex flex-wrap gap-2">
      {buttons.map(({ icon: Icon, name, pressed, toggle, disabled }) => (
        <button
          key={name}
          type="button"
          aria-pressed={pressed}
          aria-label={`${name}: ${title}`}
          title={pressed ? `Bỏ khỏi ${name}` : `Thêm vào ${name}`}
          disabled={disabled}
          onClick={() => toggle(id)}
          className={cn(TOGGLE, pressed ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface', 'disabled:opacity-50')}
        >
          <Icon aria-hidden="true" className="size-5" fill={pressed ? 'currentColor' : 'none'} />
          {showLabel ? name : null}
        </button>
      ))}
    </div>
  );
}
