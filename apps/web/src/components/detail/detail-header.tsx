'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { PickButtons } from '@/components/library/pick-buttons';
import { TagEditor } from '@/components/tags/tag-editor';
import { Badge } from '@/components/ui/badge';
import { FEASIBILITY, parseSources, splitPipe, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { findTag, labelFor, tagOptions, useTagGroups } from '@/lib/use-tags';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('vi-VN');
}

export function DetailHeader({ solution, backHref }: { solution: SolutionDTO; backHref: string }) {
  const feasibility = FEASIBILITY[solution.feasibility];
  const status = STATUS[solution.status];
  const groups = useTagGroups();
  const tagGroups = [
    { key: 'device_tag', slugs: [...new Set(splitPipe(solution.tags))] },
    { key: 'custom_tag', slugs: [...new Set(splitPipe(solution.customTags))] },
  ];
  const meta = [
    ['Lĩnh vực', labelFor(tagOptions(groups, 'domain'), solution.domain)],
    ['Công nghệ', findTag(tagOptions(groups, 'tech_type'), solution.techType)?.displayLabel ?? TECH_LABEL[solution.techType]],
    ['Địa điểm', solution.location],
    ['Năm triển khai', solution.deployYear || 'Chưa có'],
    ['Ngày cập nhật', formatDate(solution.updatedAt)],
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
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 max-w-full text-[clamp(1.75rem,1.5rem+1vw,2.5rem)] leading-tight font-bold">{solution.title}</h1>
        <PickButtons id={solution.id} title={solution.title} only="shortlist" showLabel />
      </div>
      <p className="mt-2 max-w-[68ch] text-[1.0625rem] leading-relaxed whitespace-pre-wrap text-ink-muted">{solution.summary}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {tagGroups.some(({ slugs }) => slugs.length > 0) ? (
          <ul aria-label="Thẻ" className="flex min-w-0 flex-wrap gap-2">
            {tagGroups.flatMap(({ key, slugs }) => {
              const options = tagOptions(groups, key);
              return slugs.map((slug) => {
                const tag = findTag(options, slug);
                return (
                  <li key={`${key}:${slug}`} className="max-w-full">
                    <Badge variant="outline" className="max-w-full gap-1.5 [overflow-wrap:anywhere]">
                      {tag?.colorHex ? <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: tag.colorHex }} /> : null}
                      {tag?.displayLabel ?? slug}
                    </Badge>
                  </li>
                );
              });
            })}
          </ul>
        ) : null}
        <TagEditor key={solution.id} solutionId={solution.id} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        {meta.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-[var(--radius-lg)] border border-line bg-surface p-3">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="mt-1 text-sm leading-normal font-semibold whitespace-pre-wrap">{value}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
