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

function Chip({ pressed, label, count, color, onClick }: {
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
 * màu chấm thẻ (CR-058). Từ 700px xuống cuộn ngang trong hàng.
 */
export function DomainChips({ options, selected, onChange }: DomainChipsProps) {
  const all = options.find((option) => option.value === '');
  const domains = options.filter((option) => option.value !== '');
  const toggle = (value: string) =>
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  return (
    <div
      role="group"
      aria-label="Lọc theo Lĩnh vực"
      className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] min-[701px]:flex-wrap min-[701px]:overflow-x-visible"
    >
      <Chip pressed={selected.length === 0} label={all?.label ?? 'Tất cả'} onClick={() => onChange([])} />
      {domains.map((option) => (
        <Chip
          key={option.value}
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
