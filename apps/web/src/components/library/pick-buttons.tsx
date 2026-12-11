'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Bookmark, BookOpenCheck, Heart } from 'lucide-react';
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
    disabled: pending?.isShortlisted !== undefined, keepFocus: false,
  };
  const like = {
    icon: Heart, name: 'Thích', pressed: solution.isLiked, toggle: picks.toggleLike,
    title: solution.isLiked ? 'Bỏ thích' : 'Thích', disabled: pending?.isLiked !== undefined, keepFocus: false,
  };
  const read = {
    icon: BookOpenCheck, name: 'Đã đọc', pressed: solution.isRead, toggle: picks.toggleRead,
    title: solution.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc', disabled: pending?.isRead !== undefined,
    keepFocus: true,
  };
  const buttons = only ? [shortlist] : [like, shortlist, read];
  return (
    <div className="flex flex-wrap gap-2">
      {buttons.map(({ icon: Icon, name, pressed, toggle, title, disabled, keepFocus }) => (
        <button
          key={name}
          type="button"
          aria-pressed={pressed}
          aria-label={`${name}: ${solution.title}`}
          title={title}
          disabled={disabled && !keepFocus}
          aria-disabled={disabled && keepFocus ? true : undefined}
          onClick={() => { if (!disabled) toggle(solution); }}
          className={cn(TOGGLE, pressed ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface', 'disabled:opacity-50 aria-disabled:opacity-50')}
        >
          <Icon aria-hidden="true" className="size-5" fill={pressed ? 'currentColor' : 'none'} />
          {showLabel ? name : null}
        </button>
      ))}
    </div>
  );
}
