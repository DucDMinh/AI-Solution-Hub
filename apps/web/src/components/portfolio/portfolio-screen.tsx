'use client';

import * as React from 'react';
import { Folder, Printer } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAllSolutions } from '@/lib/fetch-all-solutions';
import { SCALE_LABEL, TECH_LABEL } from '@/lib/solution-view';
import { useResource } from '@/lib/use-resource';
import { labelFor, tagOptions, useTagGroups, type TagOption } from '@/lib/use-tags';

/** Chỉ liệt kê trường được phép in: ghi chú nội bộ không bao giờ vào bản in. */
function PrintItem({ solution, domains }: { solution: SolutionDTO; domains: TagOption[] }) {
  const meta = [
    labelFor(domains, solution.domain),
    TECH_LABEL[solution.techType],
    solution.scaleTier ? SCALE_LABEL[solution.scaleTier] : null,
    solution.location,
  ].filter(Boolean);
  const fields = [
    ['Tóm tắt', solution.summary],
    ['Chỉ số', solution.metrics],
    ['Phần cứng', solution.hardware],
    ['Phần mềm', solution.software],
    ['Lý do', solution.reason],
    ['Hiệu quả', solution.impact],
  ] as const;
  return (
    <article className="break-inside-avoid rounded-[var(--radius-xl)] border border-line bg-surface p-4">
      <h3 className="text-lg font-bold">{solution.title}</h3>
      <p className="text-sm text-ink-muted">{meta.join(' · ')}</p>
      <dl className="mt-3 flex flex-col gap-2">
        {fields.map(([label, value]) =>
          value ? (
            <div key={label}>
              <dt className="text-sm font-semibold">{label}</dt>
              <dd className="break-words whitespace-pre-line">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </article>
  );
}

function PortfolioBuilder({ solutions }: { solutions: SolutionDTO[] }) {
  const domains = tagOptions(useTagGroups(), 'domain');
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(new Set());
  const chosen = solutions.filter((solution) => selected.has(solution.id));
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };
  return (
    <>
      <section aria-label="Chọn giải pháp" className="mb-6 print:hidden">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setSelected(new Set(solutions.map((solution) => solution.id)))}>Chọn tất cả</Button>
          <Button variant="outline" onClick={() => setSelected(new Set())} disabled={chosen.length === 0}>Bỏ chọn tất cả</Button>
          <Button onClick={() => window.print()} disabled={chosen.length === 0}>
            <Printer aria-hidden="true" className="size-4" /> In / Lưu PDF
          </Button>
          <p className="text-sm text-ink-muted tabular-nums">Đã chọn {chosen.length}/{solutions.length}</p>
        </div>
        <ul className="grid gap-2 md:grid-cols-2">
          {solutions.map((solution) => (
            <li key={solution.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2">
                <input type="checkbox" className="size-5 shrink-0" checked={selected.has(solution.id)} onChange={() => toggle(solution.id)} />
                <span className="min-w-0 break-words">{solution.title}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
      {/* print:block: flex container làm trình duyệt bỏ qua break-inside khi in. */}
      <section aria-label="Xem trước bản in" className="flex flex-col gap-4 print:block print:space-y-4">
        <h2 className="text-xl font-bold">Portfolio giải pháp AI</h2>
        {chosen.length === 0 ? <p className="text-ink-muted">Chọn giải pháp để xem trước.</p> : null}
        {chosen.map((solution) => <PrintItem key={solution.id} solution={solution} domains={domains} />)}
      </section>
    </>
  );
}

function PortfolioContent() {
  const list = useResource('portfolio', () => fetchAllSolutions('feasibility=feasible'));
  if (list.status === 'loading') return <Skeleton data-testid="portfolio-skeleton" className="h-64 w-full" />;
  if (list.status === 'error') return <ErrorCallout message="Không tải được giải pháp khả thi." onRetry={list.reload} />;
  const solutions = list.data.filter(
    (solution) => solution.feasibility === 'feasible' && solution.status !== 'archive' && !solution.isArchived,
  );
  if (solutions.length === 0) {
    return <EmptyState icon={Folder} title="Chưa có giải pháp khả thi" description="Đánh giá giải pháp là Khả thi để đưa vào portfolio." />;
  }
  return <PortfolioBuilder solutions={solutions} />;
}

export function PortfolioScreen() {
  return (
    <>
      <div className="print:hidden">
        <PageHead title="Portfolio" description="Chọn giải pháp khả thi, xem trước rồi in hoặc lưu PDF." />
      </div>
      <PortfolioContent />
    </>
  );
}
