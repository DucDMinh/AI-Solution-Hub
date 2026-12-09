import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { Skeleton } from '@/components/ui/skeleton';
import type { LibraryQuery, LibraryView } from '@/lib/library-query';
import type { TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { SolutionCard } from './solution-card';

function gridClass(view: LibraryView): string {
  return cn('grid gap-4', view === 'grid' ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1');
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
}

export function SolutionGrid({ solutions, ...cardProps }: SolutionGridProps) {
  // CR-020: giữ bản đánh giá đã lưu theo id — badge/Portfolio đổi ngay sau Lưu và
  // lần tải nền về muộn (giá trị cũ) không kéo thẻ về giá trị trước khi lưu.
  const [evaluations, setEvaluations] = React.useState<Record<string, SolutionDTO>>({});
  const onSaved = (saved: SolutionDTO) => setEvaluations((all) => ({ ...all, [saved.id]: saved }));
  return (
    <ul className={gridClass(cardProps.view)}>
      {solutions.map((solution) => (
        <li key={solution.id} className="flex min-w-0 flex-col">
          <SolutionCard solution={evaluations[solution.id] ?? solution} onSaved={onSaved} {...cardProps} />
        </li>
      ))}
    </ul>
  );
}
