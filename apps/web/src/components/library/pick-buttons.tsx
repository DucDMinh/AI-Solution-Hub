'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Bookmark, Heart } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { cn } from '@/lib/utils';

const TOGGLE = 'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border px-2 text-sm';

interface PickButtonsProps {
  solution: SolutionDTO;
  showLabel?: boolean;
  /** Chỉ hiện nút Shortlist (header trang chi tiết, R-24); bỏ trống = nút trên thẻ. */
  only?: 'shortlist';
}

export function PickButtons({ solution, showLabel = false, only }: PickButtonsProps) {
  const picks = usePicks();
  const pending = picks.pendingPicks.get(solution.id);
  const shortlist = {
    icon: Bookmark, name: 'Danh sách rút gọn', pressed: solution.isShortlisted, toggle: picks.toggleShortlist,
    title: solution.isShortlisted ? 'Bỏ khỏi Danh sách rút gọn' : 'Thêm vào Danh sách rút gọn',
    disabled: pending?.isShortlisted !== undefined,
  };
  const like = {
    icon: Heart, name: 'Thích', pressed: solution.isLiked, toggle: picks.toggleLike,
    title: solution.isLiked ? 'Bỏ thích' : 'Thích', disabled: pending?.isLiked !== undefined,
  };
  const buttons = only ? [shortlist] : [like, shortlist];
  return (
    <div className="flex flex-wrap gap-2">
      {buttons.map(({ icon: Icon, name, pressed, toggle, title, disabled }) => (
        <button
          key={name}
          type="button"
          aria-pressed={pressed}
          aria-label={`${name}: ${solution.title}`}
          title={title}
          disabled={disabled}
          onClick={() => toggle(solution)}
          className={cn(TOGGLE, pressed ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface', 'disabled:opacity-50')}
        >
          <Icon aria-hidden="true" className="size-5" fill={pressed ? 'currentColor' : 'none'} />
          {showLabel ? name : null}
        </button>
      ))}
    </div>
  );
}
