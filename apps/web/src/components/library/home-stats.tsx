'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bookmark, Eye, Heart, Layers } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { useSolutionsTotal } from '@/lib/filter-counts';
import { cn } from '@/lib/utils';

type StatKey = 'solutions' | 'shortlist' | 'liked' | 'read';

/** Bốn số liệu Home (R-54): mỗi số là một liên kết mở danh sách tương ứng trong Thư viện. */
const STATS: readonly { key: StatKey; label: string; href: string; icon: typeof Layers; tile?: string }[] = [
  { key: 'solutions', label: 'Giải pháp AI', href: '/solutions', icon: Layers },
  { key: 'shortlist', label: 'Danh sách rút gọn', href: '/solutions?shortlisted=1', icon: Bookmark },
  { key: 'liked', label: 'Đã thích', href: '/solutions?liked=1', icon: Heart, tile: 'bg-[#fdeaf4] text-[var(--like)]' },
  { key: 'read', label: 'Đã đọc', href: '/solutions?read=1', icon: Eye },
];

/**
 * Số "Giải pháp AI" lấy từ `GET /api/solutions?pageSize=1` (R-54, CR-021 — không tải cả danh sách);
 * ba số còn lại dùng `usePicks()` nên không tăng request lặp. Đang tải/lỗi hiện "—".
 */
export function HomeStats() {
  const total = useSolutionsTotal();
  const { shortlist, ready, likedCount, readCount } = usePicks();
  const values: Record<StatKey, number | undefined> = {
    solutions: total,
    shortlist: ready ? shortlist.size : undefined,
    liked: likedCount,
    read: readCount,
  };
  return (
    // Theo cột trái (@container của màn, CR-073): bảng xem nhanh mở làm cột hẹp hơn viewport.
    <ul className="mb-5 grid grid-cols-1 gap-3 @min-[30rem]:grid-cols-2 @min-[45rem]:grid-cols-4">
      {STATS.map(({ key, label, href, icon: Icon, tile }) => (
        <li key={key}>
          <Link
            href={href}
            className="flex h-full min-h-11 items-center gap-3 rounded-[var(--radius-xl)] border border-line bg-surface-soft p-3 text-left shadow-xs hover:bg-lav-2 focus-visible:outline-2 focus-visible:outline-brand"
          >
            <span
              aria-hidden="true"
              // tile tự mang màu riêng: base không có bg/text để không xung đột class (cn chỉ join chuỗi).
              className={cn('grid size-14 shrink-0 place-items-center rounded-[var(--radius-lg)]', tile ?? 'bg-lav text-brand')}
            >
              <Icon className="size-7" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-ink-soft">{label}</span>
              <b className="block text-2xl leading-tight font-bold tabular-nums text-ink">
                {values[key] ?? '—'}
              </b>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
