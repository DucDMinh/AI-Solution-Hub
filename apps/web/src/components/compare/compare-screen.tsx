'use client';

import * as React from 'react';
import Link from 'next/link';
import { Columns2 } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { usePicks } from '@/components/layout/picks-provider';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api-client';
import { FEASIBILITY, SCALE_LABEL, TECH_LABEL } from '@/lib/solution-view';
import { useResource } from '@/lib/use-resource';
import { labelFor, tagOptions, useTagGroups, type TagOption } from '@/lib/use-tags';

const ROWS: { label: string; value: (solution: SolutionDTO, domains: TagOption[]) => string | undefined }[] = [
  { label: 'Lĩnh vực', value: (s, domains) => labelFor(domains, s.domain) },
  { label: 'Địa điểm', value: (s) => s.location },
  { label: 'Công nghệ', value: (s) => TECH_LABEL[s.techType] },
  { label: 'Quy mô', value: (s) => (s.scaleTier ? SCALE_LABEL[s.scaleTier] : undefined) },
  { label: 'Khả thi', value: (s) => FEASIBILITY[s.feasibility].label },
  { label: 'Chỉ số', value: (s) => s.metrics },
  { label: 'Phần cứng', value: (s) => s.hardware },
  { label: 'Phần mềm', value: (s) => s.software },
  { label: 'Lý do', value: (s) => s.reason },
  { label: 'Hiệu quả', value: (s) => s.impact },
];

export function CompareTable({ ids, onRemove }: { ids: string[]; onRemove: (id: string) => void }) {
  const domains = tagOptions(useTagGroups(), 'domain');
  const solutions = useResource(`compare:${ids.join(',')}`, () =>
    Promise.all(ids.map((id) => api.get<SolutionDTO>(`/api/solutions/${encodeURIComponent(id)}`))),
  );
  if (solutions.status === 'loading') return <Skeleton data-testid="compare-skeleton" className="h-64 w-full" />;
  if (solutions.status === 'error') return <ErrorCallout message="Không tải được giải pháp để so sánh." onRetry={solutions.reload} />;
  return (
    <Table aria-label="Bảng so sánh giải pháp" className="min-w-[640px] table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="w-32">Tiêu chí</TableHead>
          {solutions.data.map((solution) => (
            <TableHead key={solution.id} className="align-top">
              <Link href={`/solutions/${encodeURIComponent(solution.id)}`} className="block py-2 text-base text-brand underline">
                {solution.title}
              </Link>
              <Button variant="outline" size="sm" aria-label={`Bỏ khỏi so sánh: ${solution.title}`} onClick={() => onRemove(solution.id)}>
                Bỏ chọn
              </Button>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((row) => (
          <TableRow key={row.label}>
            <TableHead scope="row" className="align-top">{row.label}</TableHead>
            {solutions.data.map((solution) => (
              <TableCell key={solution.id} className="align-top break-words whitespace-pre-line">
                {row.value(solution, domains) || '—'}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function CompareScreen() {
  const { compare, toggleCompare } = usePicks();
  const ids = [...compare];
  return (
    <>
      <PageHead title="So sánh giải pháp" description="Đặt cạnh nhau 2–3 giải pháp đã chọn." />
      {ids.length < 2 ? (
        <EmptyState
          icon={Columns2}
          title="Chọn ít nhất 2 giải pháp để so sánh"
          description={`Đang chọn ${ids.length}/3. Bấm nút So sánh trên thẻ giải pháp trong thư viện.`}
          action={<Link href="/" className="inline-flex min-h-11 items-center underline">Đến thư viện</Link>}
        />
      ) : (
        <CompareTable ids={ids} onRemove={toggleCompare} />
      )}
    </>
  );
}
