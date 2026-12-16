'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Cpu, MapPin } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { TagDot } from '@/components/tags/tag-dot';
import { Card } from '@/components/ui/card';
import { detailContextQueryString, homeTab, selectedFilterValues, type LibraryQuery, type LibraryView } from '@/lib/library-query';
import { FEASIBILITY, imageUrls, solutionTagSlugs, splitPipe, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { findTag, labelFor, type TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { CoverImage } from './cover-image';
import { PickButtons } from './pick-buttons';

interface SolutionCardProps {
  solution: SolutionDTO;
  view: LibraryView;
  query: LibraryQuery;
  domains: TagOption[];
  tagLabels: TagOption[];
  onToggleTag: (slug: string) => void;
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

export function SolutionCard({ solution, view, query, domains, tagLabels, onToggleTag }: SolutionCardProps) {
  const metrics = splitPipe(solution.metrics).slice(0, 3);
  const tags = solutionTagSlugs(solution);
  const selectedTags = selectedFilterValues(query, 'tags');
  const feasibility = FEASIBILITY[solution.feasibility];
  const status = STATUS[solution.status];
  const isList = view === 'list';
  const src = imageUrls(solution)[0];
  // Không truyền `page`: quay lại từ Chi tiết luôn về trang 1 với nguyên bộ lọc (CR-021).
  // Trên trang chủ ghi rõ tab (kể cả Mới) để Bài trước/Bài tiếp nằm trong tab (CR-050).
  const href = `/solutions/${encodeURIComponent(solution.id)}${detailContextQueryString(query, homeTab(query))}`;

  // flex-1: Card là flex child của <li> grid — kéo giãn hết chiều cao hàng để mt-auto đẩy footer bám đáy.
  return (
    <Card className="flex min-w-0 flex-1 flex-col overflow-hidden">
      {!isList ? <CoverImage key={src} src={src} alt={solution.title} /> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className={cn(isList && 'flex items-start gap-3 sm:gap-4')}>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className={cn('gap-1.5', isList && 'max-w-full [overflow-wrap:anywhere]')}>
                <TagDot color={findTag(domains, solution.domain)?.colorHex} />
                {labelFor(domains, solution.domain)}
              </Badge>
              <Badge variant={feasibility.variant}>{feasibility.label}</Badge>
              <Badge variant="outline">{TECH_LABEL[solution.techType]}</Badge>
              <Badge variant={status.variant}>{status.label}</Badge>
            </div>
            <h3 className={cn('text-[1.0625rem] font-bold', isList && 'break-words')}>
              {/* Tiêu đề mở Chi tiết (CR-061), cùng đích với liên kết Chi tiết ở chân thẻ; thân thẻ vẫn không bấm được. */}
              <Link
                href={href}
                className="line-clamp-2 min-h-11 rounded-[var(--radius-md)] hover:underline focus-visible:outline-2 focus-visible:outline-brand"
              >
                {solution.title}
              </Link>
            </h3>
            <p className={cn('line-clamp-2 text-sm text-ink-soft', isList && 'break-words')}>{solution.summary}</p>
          </div>
          {isList ? (
            <div className="w-24 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-line sm:w-36 xl:w-48">
              <CoverImage key={src} src={src} alt={solution.title} />
            </div>
          ) : null}
        </div>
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
        {metrics.length > 0 ? (
          <ul aria-label="Chỉ số" className="flex flex-col gap-1 text-xs font-semibold break-words tabular-nums">
            {metrics.map((metric, index) => <li key={index}>{metric}</li>)}
          </ul>
        ) : null}
        <div className="mt-auto flex flex-col gap-1 text-xs text-ink-muted">
          <p className="flex items-start gap-2">
            <MapPin aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 whitespace-pre-wrap break-words">{solution.location}</span>
          </p>
          {solution.hardware ? (
            <p className="flex items-center gap-2">
              <Cpu aria-hidden="true" className="size-4 shrink-0" /> <span className="truncate">{solution.hardware}</span>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <PickButtons solution={solution} />
          <Link
            href={href}
            aria-label={`Chi tiết: ${solution.title}`}
            className="flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] px-3 text-sm font-semibold text-brand hover:bg-brand-soft"
          >
            Chi tiết <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </Card>
  );
}
