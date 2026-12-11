'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { TAB_VALUES, type LibraryTab } from '@/lib/library-query';
import { STATUS } from '@/lib/solution-view';
import { cn } from '@/lib/utils';

/** Id của vùng danh sách trang chủ; mỗi tab trỏ về đây qua `aria-controls`. */
export const TAB_PANEL_ID = 'library-tabpanel';

/** Id của nút tab; vùng danh sách trỏ tới đây bằng `aria-labelledby`. */
export function tabId(tab: LibraryTab): string {
  return `library-tab-${tab}`;
}

interface LibraryTabsProps {
  tab: LibraryTab;
  /** Số bài của từng tab; `undefined` (đang tải hoặc lỗi) hiện "—" và không chặn danh sách. */
  counts: Record<LibraryTab, number | undefined>;
  onChange: (tab: LibraryTab) => void;
}

/** Tab Mới / Lưu trữ của trang chủ (CR-050): roving tabIndex, phím trái/phải đổi tab và focus. */
export function LibraryTabs({ tab, counts, onChange }: LibraryTabsProps) {
  const buttons = React.useRef<Partial<Record<LibraryTab, HTMLButtonElement | null>>>({});

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: LibraryTab = tab === 'new' ? 'archive' : 'new';
    onChange(next);
    buttons.current[next]?.focus();
  }

  return (
    <div role="tablist" aria-label="Trạng thái giải pháp" className="mb-4 flex flex-wrap gap-2">
      {TAB_VALUES.map((value) => {
        const selected = value === tab;
        return (
          <button
            key={value}
            ref={(element) => { buttons.current[value] = element; }}
            id={tabId(value)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={TAB_PANEL_ID}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(value)}
            onKeyDown={onKeyDown}
            className={cn(
              'flex min-h-11 items-center gap-2 rounded-[var(--radius-pill)] border px-4 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand',
              selected ? 'border-brand bg-brand-soft text-brand' : 'border-input bg-surface text-ink hover:bg-surface-sage',
            )}
          >
            {STATUS[value].label}
            <span className="inline-flex h-[22px] min-w-7 items-center justify-center rounded-[var(--radius-pill)] bg-surface-sunken px-2 text-xs font-bold text-ink-muted tabular-nums">
              {counts[value] ?? '—'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface OtherTabEmptyProps {
  otherTab: LibraryTab;
  /** Số bài của tab kia khi đã đếm được; đếm lỗi thì không truyền để không hiện số sai (CR-050). */
  otherTotal?: number;
  onSwitch: (tab: LibraryTab) => void;
}

/** Tab đang mở rỗng nhưng tab kia còn bài (hoặc chưa rõ): chỉ cho sang tab kia, không báo "đã đọc hết" (CR-050). */
export function OtherTabEmpty({ otherTab, otherTotal, onSwitch }: OtherTabEmptyProps) {
  const label = STATUS[otherTab].label;
  const description = otherTotal === undefined
    ? `Tab ${label} có thể còn giải pháp khớp với điều kiện đang chọn.`
    : `Tab ${label} có ${otherTotal} giải pháp khớp với điều kiện đang chọn.`;
  return (
    <EmptyState
      icon={Search}
      title="Không có giải pháp ở tab này"
      description={description}
      action={<Button onClick={() => onSwitch(otherTab)}>Sang tab {label}</Button>}
    />
  );
}
