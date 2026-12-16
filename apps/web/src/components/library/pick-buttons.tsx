'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Bookmark, BookOpenCheck, Heart } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { cn } from '@/lib/utils';

const TOGGLE = 'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border px-2 text-sm';
// Thanh Chi tiết (CR-061): từ md xếp dọc, icon trên nhãn; dưới md hàng ngang chỉ biểu tượng.
const RESPONSIVE_CONTAINER = 'md:flex-col md:items-stretch';
const RESPONSIVE_TOGGLE = 'md:flex-col md:gap-1 md:px-1 md:text-xs';

interface PickButtonsProps {
  solution: SolutionDTO;
  /** Nhãn chữ luôn hiện. */
  showLabel?: boolean;
  /** Thanh Chi tiết: nhãn chỉ hiện từ md và bố cục dọc từ md; mặc định giữ bố cục hàng ngang của thẻ. */
  responsive?: boolean;
}

export function PickButtons({ solution, showLabel = false, responsive = false }: PickButtonsProps) {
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
    title: solution.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc',
    // Shortlist đang chờ lưu: PATCH is_read:false gửi sau sẽ xếp sau PATCH Shortlist và cho kết quả Shortlist + chưa đọc.
    disabled: pending?.isRead !== undefined || pending?.isShortlisted !== undefined,
    keepFocus: true,
  };
  const buttons = [like, shortlist, read];
  const label = (name: string) => {
    if (responsive) return <span className="hidden md:inline">{name}</span>;
    return showLabel ? name : null;
  };
  return (
    <div className={cn('flex flex-wrap gap-2', responsive && RESPONSIVE_CONTAINER)}>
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
          className={cn(
            TOGGLE,
            responsive && RESPONSIVE_TOGGLE,
            pressed ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface',
            'disabled:opacity-50 aria-disabled:opacity-50',
          )}
        >
          <Icon aria-hidden="true" className="size-5" fill={pressed ? 'currentColor' : 'none'} />
          {label(name)}
        </button>
      ))}
    </div>
  );
}
