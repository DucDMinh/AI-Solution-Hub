'use client';

import * as React from 'react';
import { Bookmark, Folder } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { cn } from '@/lib/utils';

const TOGGLE = 'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border px-2 text-sm';

interface PickButtonsProps {
  id: string;
  title: string;
  showLabel?: boolean;
  /** Chỉ hiện nút Shortlist (header trang chi tiết, R-24); bỏ trống = nút trên thẻ. */
  only?: 'shortlist';
  /** Thêm nút Portfolio (chỉ thẻ giải pháp dùng); bị bỏ qua khi có `only`. */
  portfolioEligible?: boolean;
}

/** Chọn nhanh: Shortlist luôn có; Portfolio thêm khi thẻ đủ điều kiện. */
export function PickButtons({ id, title, showLabel = false, only, portfolioEligible = false }: PickButtonsProps) {
  const picks = usePicks();
  const shortlist = { icon: Bookmark, name: 'Danh sách rút gọn', pressed: picks.shortlist.has(id), toggle: picks.toggleShortlist, disabled: !picks.ready };
  const portfolio = { icon: Folder, name: 'Hồ sơ giải pháp', pressed: picks.portfolio.includes(id), toggle: picks.togglePortfolio, disabled: !picks.portfolioReady };
  const cardButtons = [shortlist, ...(portfolioEligible ? [portfolio] : [])];
  const buttons = only ? [shortlist] : cardButtons;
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
