'use client';

import * as React from 'react';
import Link from 'next/link';
import { MAX_COMPARE, usePicks } from '@/components/layout/picks-provider';

/** Lối vào màn So sánh từ thư viện; ẩn khi chưa chọn mục nào. */
export function CompareBar() {
  const { compare } = usePicks();
  if (compare.size === 0) return null;
  return (
    <div className="sticky bottom-3 z-[var(--z-dock)] flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-xl)] border border-brand bg-surface p-3 shadow-dock">
      <p className="font-semibold tabular-nums">Đã chọn {compare.size}/{MAX_COMPARE}</p>
      {compare.size < 2 ? (
        <p className="text-sm text-ink-muted">Chọn thêm để so sánh</p>
      ) : (
        <Link href="/compare" className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-primary px-4 text-sm font-medium text-primary-foreground">
          So sánh ngay
        </Link>
      )}
    </div>
  );
}
