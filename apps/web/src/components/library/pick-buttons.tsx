'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Bookmark, BookOpenCheck, Heart } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { cn } from '@/lib/utils';

export type PickKind = 'like' | 'shortlist' | 'read';

/** toggle = thanh Chi tiết · heart = tim trên ảnh · mini = nút nhỏ · square = cạnh tiêu đề · text = nút chữ. */
export type PickVariant = 'toggle' | 'heart' | 'mini' | 'square' | 'text';

const TOGGLE = 'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border px-2 text-sm';
// Thanh Chi tiết (CR-061): từ md xếp dọc, icon trên nhãn; dưới md hàng ngang chỉ biểu tượng.
const RESPONSIVE_CONTAINER = 'md:flex-col md:items-stretch';
const RESPONSIVE_TOGGLE = 'md:flex-col md:gap-1 md:px-1 md:text-xs';
/** Tim trên ảnh: tròn, nền tối mờ để biểu tượng trắng đọc được trên mọi bìa. size-11 = 44px (touch target mobile). */
const HEART = 'grid size-11 place-items-center rounded-full bg-black/25 text-white';
const MINI = 'grid size-11 place-items-center rounded-[var(--radius-md)]';
const SQUARE = 'grid size-11 place-items-center rounded-[var(--radius-md)] border';
/** Nút chữ (phase 4/5): không `aria-label` để tên nút đúng chữ hiển thị, tránh label-in-name. */
const TEXT = 'inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-pill)] border px-4 text-sm font-semibold';

/** Tập nút mặc định của từng biến thể; phase 4/5 chọn tập khác qua prop `buttons`. */
const DEFAULT_BUTTONS: Record<PickVariant, readonly PickKind[]> = {
  toggle: ['like', 'shortlist', 'read'],
  heart: ['like'],
  mini: ['shortlist', 'read'],
  square: ['like', 'shortlist', 'read'],
  text: ['shortlist'],
};

function baseClass(variant: PickVariant): string {
  if (variant === 'heart') return HEART;
  if (variant === 'mini') return MINI;
  if (variant === 'square') return SQUARE;
  if (variant === 'text') return TEXT;
  return TOGGLE;
}

function toneClass(variant: PickVariant, pressed: boolean): string {
  if (variant === 'heart') return pressed ? 'text-[#ff4d7d]' : 'text-white';
  if (variant === 'mini') return pressed ? 'bg-lav text-brand' : 'text-ink-muted hover:bg-lav';
  if (variant === 'text') return pressed ? 'border-brand bg-brand-soft text-brand' : 'border-input bg-surface text-ink hover:bg-surface-sage';
  return pressed ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface';
}

/** Bộ nhãn chữ của biến thể `text` cho nút Shortlist: `list` = danh sách rút gọn, `save` = lưu lại. */
export type TextLabels = 'list' | 'save';

const TEXT_LABELS: Record<TextLabels, { on: string; off: string }> = {
  list: { on: 'Đã trong danh sách', off: 'Thêm vào danh sách' },
  save: { on: 'Đã lưu', off: 'Lưu lại' },
};

/** Nhãn chữ: chỉ Shortlist mang bộ nhãn theo ngữ cảnh; kind khác hiện tên của chính nó. */
function textLabelOf(kind: PickKind, name: string, pressed: boolean, labels: TextLabels): string {
  if (kind !== 'shortlist') return name;
  return pressed ? TEXT_LABELS[labels].on : TEXT_LABELS[labels].off;
}

interface PickButtonsProps {
  solution: SolutionDTO;
  /** Nhãn chữ luôn hiện. */
  showLabel?: boolean;
  /** Thanh Chi tiết: nhãn chỉ hiện từ md và bố cục dọc từ md; mặc định giữ bố cục hàng ngang của thẻ. */
  responsive?: boolean;
  /** Biểu thức nút; mặc định `toggle` (thanh Chi tiết) để giữ hành vi cũ. */
  variant?: PickVariant;
  /** Tập nút hiển thị; mặc định theo biến thể. */
  buttons?: readonly PickKind[];
  /** Bộ nhãn chữ của biến thể `text`; chỉ ảnh hưởng nút Shortlist. */
  textLabels?: TextLabels;
  /** Khi đang lưu, nút dùng `aria-disabled` thay vì `disabled` để không làm mất focus (bảng xem nhanh giữ focus trong bảng). */
  holdFocus?: boolean;
}

export function PickButtons({ solution, showLabel = false, responsive = false, variant = 'toggle', buttons, textLabels = 'list', holdFocus = false }: PickButtonsProps) {
  const picks = usePicks();
  const pending = picks.pendingPicks.get(solution.id);
  const defs: Record<PickKind, {
    icon: typeof Heart; name: string; pressed: boolean; toggle: (solution: SolutionDTO) => void;
    title: string; disabled: boolean; keepFocus: boolean;
  }> = {
    shortlist: {
      icon: Bookmark, name: 'Danh sách rút gọn', pressed: solution.isShortlisted, toggle: picks.toggleShortlist,
      title: solution.isShortlisted ? 'Bỏ khỏi Danh sách rút gọn' : 'Thêm vào Danh sách rút gọn',
      disabled: pending?.isShortlisted !== undefined, keepFocus: false,
    },
    like: {
      icon: Heart, name: 'Thích', pressed: solution.isLiked, toggle: picks.toggleLike,
      title: solution.isLiked ? 'Bỏ thích' : 'Thích', disabled: pending?.isLiked !== undefined, keepFocus: false,
    },
    read: {
      icon: BookOpenCheck, name: 'Đã đọc', pressed: solution.isRead, toggle: picks.toggleRead,
      title: solution.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc',
      // Shortlist đang chờ lưu: PATCH is_read:false gửi sau sẽ xếp sau PATCH Shortlist và cho kết quả Shortlist + chưa đọc.
      disabled: pending?.isRead !== undefined || pending?.isShortlisted !== undefined,
      keepFocus: true,
    },
  };
  const kinds = buttons ?? DEFAULT_BUTTONS[variant];
  return (
    <div className={cn('flex flex-wrap gap-2', responsive && RESPONSIVE_CONTAINER)}>
      {kinds.map((kind) => {
        const { icon: Icon, name, pressed, toggle, title, disabled, keepFocus: keepsFocusWhenPending } = defs[kind];
        const keepFocus = holdFocus || keepsFocusWhenPending;
        return (
          <button
            key={kind}
            type="button"
            // Nút `text` của rút gọn đã đổi chữ theo trạng thái nên không kèm aria-pressed.
            aria-pressed={variant === 'text' && kind === 'shortlist' ? undefined : pressed}
            // Focus-restore (CR-057) tìm nút lại theo aria-label: giữ nhãn ở mọi biến thể trừ `text`.
            aria-label={variant === 'text' ? undefined : `${name}: ${solution.title}`}
            title={title}
            disabled={disabled && !keepFocus}
            aria-disabled={disabled && keepFocus ? true : undefined}
            onClick={() => { if (!disabled) toggle(solution); }}
            className={cn(
              baseClass(variant),
              responsive && RESPONSIVE_TOGGLE,
              toneClass(variant, pressed),
              'disabled:opacity-50 aria-disabled:opacity-50',
            )}
          >
            <Icon aria-hidden="true" className="size-5" fill={pressed ? 'currentColor' : 'none'} />
            {variant === 'text'
              ? <span>{textLabelOf(kind, name, pressed, textLabels)}</span>
              : responsive
                ? <span className="hidden md:inline">{name}</span>
                : showLabel ? name : null}
          </button>
        );
      })}
    </div>
  );
}
