import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Skeleton } from '@/components/ui/skeleton';
import type { LibraryQuery, LibraryView } from '@/lib/library-query';
import type { TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { SolutionCard, type OpenQuickViewHandler } from './solution-card';
import { SolutionRow } from './solution-row';

/** Khi bảng xem nhanh đứng cạnh lưới (từ xl), lưới theo mẫu auto-fill 262px để không thành 3 cột hẹp (R-55). */
function gridClass(view: LibraryView, beside = false): string {
  const columns = view === 'grid'
    ? cn('grid-cols-1 min-[701px]:grid-cols-2', beside ? 'xl:grid-cols-[repeat(auto-fill,minmax(262px,1fr))]' : 'xl:grid-cols-3')
    : 'grid-cols-1';
  return cn('grid gap-4', columns);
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
  view: LibraryView;
  query: LibraryQuery;
  domains: TagOption[];
  tagLabels: TagOption[];
  onToggleTag: (slug: string) => void;
  onOpen: OpenQuickViewHandler;
  beside?: boolean;
  /** Id bài đang mở trong bảng xem nhanh (chỉ khi bảng mở). */
  activeId?: string;
}

export function SolutionGrid({ solutions, view, beside, activeId, ...cardProps }: SolutionGridProps) {
  return (
    <ul className={gridClass(view, beside)}>
      {solutions.map((solution) => (
        <li key={solution.id} className="flex min-w-0 flex-col">
          {view === 'grid'
            ? <SolutionCard solution={solution} active={solution.id === activeId} {...cardProps} />
            : <SolutionRow solution={solution} active={solution.id === activeId} {...cardProps} />}
        </li>
      ))}
    </ul>
  );
}
