import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { FEASIBILITY, parseSources, STATUS, TECH_LABEL } from '@/lib/solution-view';

export function DetailHeader({ solution, backHref }: { solution: SolutionDTO; backHref: string }) {
  const feasibility = FEASIBILITY[solution.feasibility];
  const status = STATUS[solution.status];
  const meta = [
    ['Lĩnh vực', solution.domain],
    ['Công nghệ', TECH_LABEL[solution.techType]],
    ['Địa điểm', solution.location],
    ['Nguồn', parseSources(solution.sources)[0]?.name ?? 'Chưa có'],
  ];
  return (
    <header className="mb-6">
      <Link href={backHref} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand">
        <ArrowLeft aria-hidden="true" className="size-4" /> Về Thư viện
      </Link>
      <div className="mt-2 flex flex-wrap gap-2">
        <Badge variant={feasibility.variant}>{feasibility.label}</Badge>
        <Badge variant={status.variant}>{status.label}</Badge>
        {solution.isArchived ? <Badge variant="danger">Thiếu khỏi Sheet</Badge> : null}
      </div>
      <h1 className="mt-3 text-[clamp(1.75rem,1.5rem+1vw,2.5rem)] leading-tight font-bold">{solution.title}</h1>
      <p className="mt-2 max-w-[68ch] text-[1.0625rem] text-ink-muted">{solution.summary}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {meta.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-[var(--radius-lg)] border border-line bg-surface p-3">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="mt-1 text-sm font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
