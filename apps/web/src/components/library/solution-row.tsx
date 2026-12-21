'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { coverImage, STATUS } from '@/lib/solution-view';
import { cn } from '@/lib/utils';
import { CoverImage } from './cover-image';
import { SolutionFooter, SolutionMeta, SolutionTags, detailHref, quickViewClick, type SolutionCardContentProps } from './solution-card';

/**
 * Hàng dạng danh sách: bìa nằm trong hàng đầu (cạnh tiêu đề), địa điểm và liên kết Chi tiết
 * ở ngoài hàng đó; nút pick thứ tự [Thích, Danh sách rút gọn, Đã đọc] như dạng lưới.
 */
export function SolutionRow({ solution, query, domains, tagLabels, onToggleTag, onOpen, active }: SolutionCardContentProps) {
  const src = coverImage(solution);
  const status = STATUS[solution.status];
  const href = detailHref(solution, query);
  return (
    <Card className={cn('flex min-w-0 flex-1 flex-col overflow-hidden', active && 'ring-2 ring-brand')}>
      <div className="flex items-start gap-3 p-3 sm:gap-4 min-[701px]:items-center min-[701px]:gap-7">
        <div className="relative w-24 shrink-0 self-center overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface-sage sm:w-36 xl:w-48">
          <CoverImage solution={solution} src={src} placeholderSize="row" />
          <span className="absolute top-1.5 left-1.5 inline-flex min-h-5 items-center rounded-full bg-white/95 px-2 text-xs font-semibold text-ink shadow-xs">
            {status.label}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="text-[0.9375rem] font-bold">
            <Link
              href={href}
              onClick={quickViewClick(solution, onOpen)}
              aria-current={active ? 'true' : undefined}
              className="line-clamp-2 min-h-11 rounded-[var(--radius-md)] hover:underline focus-visible:outline-2 focus-visible:outline-brand"
            >
              {solution.title}
            </Link>
          </h3>
          <p className="line-clamp-2 text-sm text-ink-soft">{solution.summary}</p>
          <SolutionTags solution={solution} query={query} domains={domains} tagLabels={tagLabels} onToggleTag={onToggleTag} />
        </div>
      </div>
      <div className="px-3 sm:px-4">
        <SolutionMeta solution={solution} />
      </div>
      <div className="mt-auto px-3 pb-3 sm:px-4">
        <SolutionFooter solution={solution} href={href} buttons={['like', 'shortlist', 'read']} onOpen={onOpen} />
      </div>
    </Card>
  );
}
