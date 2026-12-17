'use client';

import * as React from 'react';
import { TagDot } from '@/components/tags/tag-dot';
import { cn } from '@/lib/utils';

/** Một lựa chọn Lĩnh vực kèm số bài; `value: ''` là chip "Tất cả". */
export interface DomainChipOption {
  value: string;
  label: string;
  count?: number;
  color?: string | null;
}

interface DomainChipsProps {
  options: DomainChipOption[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
}

function Chip({ value, pressed, label, count, color, onClick }: {
  value: string;
  pressed: boolean;
  label: string;
  count?: number;
  color?: string | null;
  onClick: () => void;
}) {
  // Số đếm qua `aria-describedby` như option của LibrarySelect: không thuộc tên nút (CR-055).
  const id = React.useId();
  return (
    <button
      type="button"
      data-value={value}
      aria-pressed={pressed}
      aria-describedby={count === undefined ? undefined : id}
      onClick={onClick}
      className={cn(
        'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border px-3.5 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand',
        pressed
          ? 'border-brand bg-brand font-semibold text-white'
          : 'border-line bg-lav text-ink-soft hover:bg-lav-2',
      )}
    >
      <TagDot color={color} />
      {label}
      {count === undefined ? null : (
        <span id={id} aria-hidden="true" className={cn('tabular-nums', pressed ? 'text-white/85' : 'text-ink-muted')}>
          {count}
        </span>
      )}
    </button>
  );
}

/**
 * Chip chọn Lĩnh vực (R-21): chọn nhiều, "Tất cả" bỏ chọn, giữ số đếm (CR-055) và
 * màu chấm thẻ (CR-058). Từ 700px xuống cuộn ngang trong hàng; phần đệm bù vòng focus.
 */
export function DomainChips({ options, selected, onChange }: DomainChipsProps) {
  const all = options.find((option) => option.value === '');
  const domains = options.filter((option) => option.value !== '');
  const group = React.useRef<HTMLDivElement>(null);
  // Chip đang focus (data-value). Khi nó bị gỡ khỏi DOM (hết bài) trình duyệt đưa focus về body,
  // nên đưa focus về "Tất cả" để bàn phím không bị rơi khỏi nhóm.
  const focused = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    const value = focused.current;
    if (value === null || options.some((option) => option.value === value)) return;
    focused.current = null;
    const lostFocus = document.activeElement === null || document.activeElement === document.body;
    if (lostFocus) group.current?.querySelector<HTMLButtonElement>('button[data-value=""]')?.focus();
  });
  const toggle = (value: string) =>
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  return (
    <div
      ref={group}
      role="group"
      aria-label="Lọc theo Lĩnh vực"
      onFocus={(event) => { focused.current = (event.target as HTMLElement).dataset.value ?? null; }}
      // Chỉ giữ dấu khi blur do node bị gỡ. Blur ra phần tử khác hoặc bấm ra nền (node còn đó) thì bỏ dấu,
      // để lần gỡ chip sau này không kéo focus và cuộn trang.
      onBlur={(event) => {
        const node = event.target as HTMLElement;
        if (event.relatedTarget) { focused.current = null; return; }
        queueMicrotask(() => { if (node.isConnected && document.activeElement !== node) focused.current = null; });
      }}
      className="-mx-1.5 -my-1.5 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto p-1.5 [scrollbar-width:none] min-[701px]:flex-wrap min-[701px]:overflow-x-visible"
    >
      <Chip value="" pressed={selected.length === 0} label={all?.label ?? 'Tất cả'} onClick={() => onChange([])} />
      {domains.map((option) => (
        <Chip
          key={option.value}
          value={option.value}
          pressed={selected.includes(option.value)}
          label={option.label}
          count={option.count}
          color={option.color}
          onClick={() => toggle(option.value)}
        />
      ))}
    </div>
  );
}
