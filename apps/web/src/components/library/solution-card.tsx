'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Cpu, MapPin } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import type { LibraryView } from '@/lib/library-query';
import { FEASIBILITY, imageUrls, splitPipe, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { labelFor, type TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { CoverImage } from './cover-image';
import { PickButtons } from './pick-buttons';

interface SolutionCardProps {
  solution: SolutionDTO;
  view: LibraryView;
  query: string;
  domains: TagOption[];
}

export function SolutionCard({ solution, view, query, domains }: SolutionCardProps) {
  const metrics = splitPipe(solution.metrics).slice(0, 3);
  const feasibility = FEASIBILITY[solution.feasibility];
  const status = STATUS[solution.status];
  const src = imageUrls(solution)[0];
  const href = `/solutions/${encodeURIComponent(solution.id)}${query}`;

  return (
    <Card className={cn('flex min-w-0 flex-col overflow-hidden', view === 'list' && 'sm:flex-row')}>
      <CoverImage key={src} src={src} alt={solution.title} className={view === 'list' ? 'sm:w-[200px] sm:shrink-0 sm:self-start' : undefined} />
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">{labelFor(domains, solution.domain)}</Badge>
          <Badge variant={feasibility.variant}>{feasibility.label}</Badge>
          <Badge variant="outline">{TECH_LABEL[solution.techType]}</Badge>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
        <h3 className="line-clamp-2 text-[1.0625rem] font-bold">{solution.title}</h3>
        <p className="line-clamp-2 text-sm text-ink-soft">{solution.summary}</p>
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
        <div className="flex items-center justify-between gap-2 pt-2">
          <PickButtons id={solution.id} title={solution.title} />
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
