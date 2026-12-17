import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { usePicks } from '@/components/layout/picks-provider';
import { Skeleton } from '@/components/ui/skeleton';
import type { LibraryQuery, LibraryView } from '@/lib/library-query';
import type { TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { SolutionCard } from './solution-card';
import { SolutionRow } from './solution-row';

// Từ 700px xuống lưới 1 cột; trên 700px 2 cột, xl 3 cột (R-53 responsive).
function gridClass(view: LibraryView): string {
  return cn('grid gap-4', view === 'grid' ? 'grid-cols-1 min-[701px]:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1');
}

export function SolutionGridSkeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải giải pháp" className={gridClass('grid')}>
      {[0, 1, 2, 3, 4, 5].map((card) => (
        <div key={card} data-testid="card-skeleton" className="flex flex-col gap-3">
          <Skeleton className="aspect-video w-full" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

interface SolutionGridProps {
  solutions: SolutionDTO[];
  fetchedBefore: number;
  view: LibraryView;
  query: LibraryQuery;
  domains: TagOption[];
  tagLabels: TagOption[];
  onToggleTag: (slug: string) => void;
}

export function SolutionGrid({ solutions, fetchedBefore, view, ...cardProps }: SolutionGridProps) {
  const { withEdits } = usePicks();
  return (
    <ul className={gridClass(view)}>
      {solutions.map((solution) => (
        <li key={solution.id} className="flex min-w-0 flex-col">
          {view === 'grid'
            ? <SolutionCard solution={withEdits(solution, fetchedBefore)} {...cardProps} />
            : <SolutionRow solution={withEdits(solution, fetchedBefore)} {...cardProps} />}
        </li>
      ))}
    </ul>
  );
}
