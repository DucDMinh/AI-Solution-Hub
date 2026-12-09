'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Cpu, MapPin } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { libraryQueryString, selectedFilterValues, type CardFilterKey, type LibraryQuery, type LibraryView } from '@/lib/library-query';
import { isPortfolioEligible } from '@/lib/portfolio-eligibility';
import { FEASIBILITY, imageUrls, splitPipe, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { labelFor, type TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { CoverImage } from './cover-image';
import { PickButtons } from './pick-buttons';

interface SolutionCardProps {
  solution: SolutionDTO;
  view: LibraryView;
  query: LibraryQuery;
  domains: TagOption[];
  onToggleFilter: (key: CardFilterKey, value: string) => void;
}

interface FilterBadgeProps {
  pressed: boolean;
  onClick: () => void;
  variant: BadgeProps['variant'];
  children: string;
}

function FilterBadge({ pressed, onClick, variant, children }: FilterBadgeProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="flex min-h-11 min-w-11 max-w-full items-center justify-center rounded-[var(--radius-md)] px-0.5 hover:bg-surface-sage focus-visible:outline-2 focus-visible:outline-brand"
    >
      <Badge
        variant={variant}
        className={cn('max-w-full text-left [overflow-wrap:anywhere]', pressed && 'ring-2 ring-brand')}
      >
        {children}
      </Badge>
    </button>
  );
}

export function SolutionCard({ solution, view, query, domains, onToggleFilter }: SolutionCardProps) {
  const metrics = splitPipe(solution.metrics).slice(0, 3);
  const feasibility = FEASIBILITY[solution.feasibility];
  const status = STATUS[solution.status];
  const isList = view === 'list';
  const src = imageUrls(solution)[0];
  const href = `/solutions/${encodeURIComponent(solution.id)}${libraryQueryString(query)}`;
  const badges = [
    { key: 'domain', label: labelFor(domains, solution.domain), variant: 'secondary' },
    { key: 'feasibility', ...feasibility },
    { key: 'techType', label: TECH_LABEL[solution.techType], variant: 'outline' },
    { key: 'status', ...status },
  ] as const;

  // flex-1: Card là flex child của <li> grid — kéo giãn hết chiều cao hàng để mt-auto đẩy footer bám đáy.
  return (
    <Card className="flex min-w-0 flex-1 flex-col overflow-hidden">
      {!isList ? <CoverImage key={src} src={src} alt={solution.title} /> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className={cn(isList && 'flex items-start gap-3 sm:gap-4')}>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap gap-x-1">
              {badges.map(({ key, label, variant }) => (
                <FilterBadge
                  key={key}
                  variant={variant}
                  pressed={selectedFilterValues(query, key).includes(solution[key])}
                  onClick={() => onToggleFilter(key, solution[key])}
                >
                  {label}
                </FilterBadge>
              ))}
            </div>
            <h3 className={cn('line-clamp-2 text-[1.0625rem] font-bold', isList && 'break-words')}>{solution.title}</h3>
            <p className={cn('line-clamp-2 text-sm text-ink-soft', isList && 'break-words')}>{solution.summary}</p>
          </div>
          {isList ? (
            <div className="w-24 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-line sm:w-36 xl:w-48">
              <CoverImage key={src} src={src} alt={solution.title} />
            </div>
          ) : null}
        </div>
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
          <PickButtons id={solution.id} title={solution.title} portfolioEligible={isPortfolioEligible(solution)} />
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
