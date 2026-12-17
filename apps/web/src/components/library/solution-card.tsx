'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { TagDot } from '@/components/tags/tag-dot';
import { Card } from '@/components/ui/card';
import { detailContextQueryString, homeTab, selectedFilterValues, type LibraryQuery } from '@/lib/library-query';
import { FEASIBILITY, imageUrls, solutionTagSlugs, STATUS } from '@/lib/solution-view';
import { findTag, labelFor, type TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { CoverImage } from './cover-image';
import { PickButtons, type PickKind } from './pick-buttons';

export interface SolutionCardContentProps {
  solution: SolutionDTO;
  query: LibraryQuery;
  domains: TagOption[];
  tagLabels: TagOption[];
  onToggleTag: (slug: string) => void;
}

/** Ngày cập nhật DD/MM/YYYY; giá trị không parse được thì giữ nguyên (mẫu detail-header). */
export function formatUpdated(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('vi-VN');
}

/** Không truyền `page`: quay lại từ Chi tiết luôn về trang 1 với nguyên bộ lọc (CR-021).
 *  Trên trang chủ ghi rõ tab (kể cả Mới) để Bài trước/Bài tiếp nằm trong tab (CR-050). */
export function detailHref(solution: SolutionDTO, query: LibraryQuery): string {
  return `/solutions/${encodeURIComponent(solution.id)}${detailContextQueryString(query, homeTab(query))}`;
}

interface TagButtonProps {
  pressed: boolean;
  onClick: () => void;
  children: string;
  color?: string | null;
}

function TagButton({ pressed, onClick, children, color }: TagButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="flex min-h-11 min-w-11 max-w-full items-center justify-center rounded-[var(--radius-md)] px-0.5 hover:bg-surface-sage focus-visible:outline-2 focus-visible:outline-brand"
    >
      <Badge
        variant="outline"
        className={cn('max-w-full gap-1.5 text-left [overflow-wrap:anywhere]', pressed && 'ring-2 ring-brand')}
      >
        <TagDot color={color} />
        {children}
      </Badge>
    </button>
  );
}

/** Lĩnh vực + Khả thi + thẻ thiết bị/tùy chỉnh bấm được để lọc (CR-022, Q6) — dùng chung cho lưới và danh sách. */
export function SolutionTags({ solution, query, domains, tagLabels, onToggleTag }: SolutionCardContentProps) {
  const tags = solutionTagSlugs(solution);
  const selectedTags = selectedFilterValues(query, 'tags');
  const feasibility = FEASIBILITY[solution.feasibility];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant="secondary" className="max-w-full gap-1.5 [overflow-wrap:anywhere]">
        <TagDot color={findTag(domains, solution.domain)?.colorHex} />
        {labelFor(domains, solution.domain)}
      </Badge>
      <Badge variant={feasibility.variant}>{feasibility.label}</Badge>
      {tags.length > 0 ? (
        <ul aria-label="Thẻ" className="flex flex-wrap gap-x-1">
          {tags.map((slug) => (
            <li key={slug} className="max-w-full">
              <TagButton
                pressed={selectedTags.includes(slug)}
                onClick={() => onToggleTag(slug)}
                color={findTag(tagLabels, slug)?.colorHex}
              >
                {labelFor(tagLabels, slug)}
              </TagButton>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Địa điểm + ngày cập nhật (R-20); không có phần cứng và chỉ số trên thẻ. */
export function SolutionMeta({ solution }: { solution: SolutionDTO }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-ink-muted">
      <p className="flex items-start gap-2">
        <MapPin aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 whitespace-pre-wrap break-words">{solution.location}</span>
      </p>
      <p className="flex items-center gap-2">
        <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0">Cập nhật: {formatUpdated(solution.updatedAt)}</span>
      </p>
    </div>
  );
}

/** Chân thẻ: nút pick + liên kết "Xem chi tiết" (vẫn là link thật tới `/solutions/[id]`). */
export function SolutionFooter({ solution, href, buttons }: {
  solution: SolutionDTO;
  href: string;
  buttons: readonly PickKind[];
}) {
  return (
    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
      <PickButtons solution={solution} variant="mini" buttons={buttons} />
      <Link
        href={href}
        aria-label={`Xem chi tiết: ${solution.title}`}
        className="flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] px-3 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand"
      >
        Xem chi tiết <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}

/** Bìa lưới: cao cố định, nhãn trạng thái theo `status` của bài + tim trên ảnh (R-20). */
function SolutionCover({ solution }: { solution: SolutionDTO }) {
  const src = imageUrls(solution)[0];
  const status = STATUS[solution.status];
  return (
    <div className="relative h-[9.375rem] shrink-0 overflow-hidden bg-surface-sage min-[701px]:h-[7.125rem]">
      <CoverImage key={src} src={src} alt={solution.title} className="h-full" />
      <span className="absolute top-2.5 left-3 inline-flex min-h-6 items-center rounded-full bg-white/95 px-2.5 text-xs font-semibold text-ink shadow-xs">
        {status.label}
      </span>
      <div className="absolute top-1 right-1.5">
        <PickButtons solution={solution} variant="heart" />
      </div>
    </div>
  );
}

/** Thẻ dạng lưới: bìa + nội dung; `flex-1` để Card kéo hết chiều cao hàng của `<li>` (CR-015). */
export function SolutionCard({ solution, query, domains, tagLabels, onToggleTag }: SolutionCardContentProps) {
  const href = detailHref(solution, query);
  return (
    <Card className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <SolutionCover solution={solution} />
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="text-[1.0625rem] font-bold">
            {/* Tiêu đề mở Chi tiết (CR-061), cùng đích với liên kết Chi tiết ở chân thẻ; thân thẻ vẫn không bấm được. */}
            <Link
              href={href}
              className="line-clamp-2 min-h-11 rounded-[var(--radius-md)] hover:underline focus-visible:outline-2 focus-visible:outline-brand"
            >
              {solution.title}
            </Link>
          </h3>
          <p className="line-clamp-2 text-sm text-ink-soft">{solution.summary}</p>
        </div>
        <SolutionTags solution={solution} query={query} domains={domains} tagLabels={tagLabels} onToggleTag={onToggleTag} />
        <SolutionMeta solution={solution} />
        <SolutionFooter solution={solution} href={href} buttons={['shortlist', 'read']} />
      </div>
    </Card>
  );
}
