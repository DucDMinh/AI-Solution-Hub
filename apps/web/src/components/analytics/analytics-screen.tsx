'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChartColumn } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { StatCard } from '@/components/common/stat-card';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAllSolutions } from '@/lib/fetch-all-solutions';
import { LIBRARY_PATH } from '@/lib/library-paths';
import type { FilterKey } from '@/lib/library-query';
import { FEASIBILITY, SCALE_LABEL, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { useResource } from '@/lib/use-resource';
import { labelFor, tagOptions, useTagGroups, type TagOption } from '@/lib/use-tags';

interface Dimension {
  title: string;
  filter: FilterKey;
  value: (solution: SolutionDTO) => string | undefined;
  label: (value: string, domains: TagOption[]) => string;
}

const lookup = (labels: Record<string, string>) => (value: string) => labels[value] ?? value;

const DIMENSIONS: Dimension[] = [
  { title: 'Lĩnh vực', filter: 'domain', value: (s) => s.domain, label: (value, domains) => labelFor(domains, value) },
  { title: 'Công nghệ', filter: 'techType', value: (s) => s.techType, label: lookup(TECH_LABEL) },
  { title: 'Trạng thái', filter: 'status', value: (s) => s.status, label: lookup({ new: STATUS.new.label, archive: STATUS.archive.label }) },
  {
    title: 'Khả thi',
    filter: 'feasibility',
    value: (s) => s.feasibility,
    label: lookup({ feasible: FEASIBILITY.feasible.label, pending: FEASIBILITY.pending.label, not_feasible: FEASIBILITY.not_feasible.label }),
  },
  { title: 'Quy mô', filter: 'scaleTier', value: (s) => s.scaleTier, label: lookup(SCALE_LABEL) },
];

const BAR_BOX = 'flex min-h-11 flex-col justify-center rounded-[var(--radius-md)] px-2';

function Bar({ label, count, max }: { label: string; count: number; max: number }) {
  return (
    <>
      <span className="flex justify-between gap-3 text-sm">
        <span className="min-w-0 break-words">{label}</span>
        <span className="font-semibold tabular-nums">{count}</span>
      </span>
      <span aria-hidden="true" className="mt-1 block h-2 rounded-[var(--radius-pill)] bg-lav">
        <span className="block h-full rounded-[var(--radius-pill)] bg-[image:var(--grad)]" style={{ width: `${(count / max) * 100}%` }} />
      </span>
    </>
  );
}

function Distribution({ dimension, solutions, domains }: { dimension: Dimension; solutions: SolutionDTO[]; domains: TagOption[] }) {
  const counts = new Map<string, number>();
  for (const solution of solutions) {
    const value = dimension.value(solution) ?? '';
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const bars = [...counts].sort((a, b) => b[1] - a[1]);
  const max = bars[0]?.[1] ?? 1;
  return (
    <section aria-label={`Phân bố theo ${dimension.title}`} className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-[1.125rem] shadow-sm">
      <h2 className="border-l-4 border-brand pl-[0.5625rem] text-[0.9375rem] leading-tight font-bold">{dimension.title}</h2>
      <ul className="flex flex-col gap-1">
        {bars.map(([value, count]) => (
          <li key={value}>
            {value ? (
              <Link href={`${LIBRARY_PATH}?${new URLSearchParams({ [dimension.filter]: value })}`} className={`${BAR_BOX} hover:bg-surface-sage`}>
                <Bar label={dimension.label(value, domains)} count={count} max={max} />
              </Link>
            ) : (
              <div className={BAR_BOX}>
                <Bar label="Chưa phân loại" count={count} max={max} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function AnalyticsContent() {
  const domains = tagOptions(useTagGroups(), 'domain');
  const list = useResource('analytics', () => fetchAllSolutions());
  if (list.status === 'loading') return <Skeleton data-testid="analytics-skeleton" className="h-64 w-full" />;
  if (list.status === 'error') return <ErrorCallout message="Không tải được dữ liệu phân tích." onRetry={list.reload} />;
  const solutions = list.data;
  if (solutions.length === 0) {
    return <EmptyState icon={ChartColumn} title="Chưa có dữ liệu để phân tích" description="Đồng bộ dữ liệu giải pháp rồi tải lại trang." />;
  }
  return (
    <>
      <div className="mb-4 sm:max-w-60">
        <StatCard label="Tổng số giải pháp" value={solutions.length} />
      </div>
      <div className="grid gap-3.5 min-[1101px]:grid-cols-2">
        {DIMENSIONS.map((dimension) => (
          <Distribution key={dimension.filter} dimension={dimension} solutions={solutions} domains={domains} />
        ))}
      </div>
    </>
  );
}

export function AnalyticsScreen() {
  return (
    <>
      <PageHead title="Phân tích" description="Phân bố giải pháp trong thư viện. Bấm một thanh để xem danh sách tương ứng." />
      <AnalyticsContent />
    </>
  );
}
