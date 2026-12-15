'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { PickButtons } from '@/components/library/pick-buttons';
import { TagDot } from '@/components/tags/tag-dot';
import { TagEditor } from '@/components/tags/tag-editor';
import { Badge } from '@/components/ui/badge';
import { FEASIBILITY, parseSources, splitPipe, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { findTag, labelFor, resolveTag, tagOptions, takenColors, useTagGroups } from '@/lib/use-tags';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('vi-VN');
}

export function DetailHeader({ solution, backHref }: { solution: SolutionDTO; backHref: string }) {
  const feasibility = FEASIBILITY[solution.feasibility];
  const status = STATUS[solution.status];
  const groups = useTagGroups();
  const allTags = tagOptions(groups, 'device_tag', 'custom_tag');
  const tagGroups = [
    { key: 'device_tag', slugs: [...new Set(splitPipe(solution.tags))] },
    { key: 'custom_tag', slugs: [...new Set(splitPipe(solution.customTags))] },
  ];
  const domainTag = findTag(tagOptions(groups, 'domain'), solution.domain);
  const meta: [string, React.ReactNode][] = [
    ['Lĩnh vực', (
      <span className="inline-flex items-center gap-1.5">
        <TagDot color={domainTag?.colorHex} />
        {labelFor(tagOptions(groups, 'domain'), solution.domain)}
      </span>
    )],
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
        <PickButtons solution={solution} only="shortlist" showLabel />
      </div>
      <p className="mt-2 max-w-[68ch] text-[1.0625rem] leading-relaxed whitespace-pre-wrap text-ink-muted">{solution.summary}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {tagGroups.some(({ slugs }) => slugs.length > 0) ? (
          <ul aria-label="Thẻ" className="flex min-w-0 flex-wrap gap-2">
            {tagGroups.flatMap(({ key, slugs }) => {
              const options = tagOptions(groups, key);
              return slugs.map((slug) => {
                // Tên: theo định nghĩa của nhóm bài, không có thì tra chéo. Màu: luôn theo resolveTag (device trước) để khớp thẻ giải pháp và bộ lọc.
                const tag = findTag(options, slug) ?? findTag(allTags, slug);
                return (
                  <li key={`${key}:${slug}`} className="max-w-full">
                    <Badge variant="outline" className="max-w-full gap-1.5 [overflow-wrap:anywhere]">
                      <TagDot color={resolveTag(groups, slug)?.colorHex} />
                      {tag?.displayLabel ?? slug}
                    </Badge>
                  </li>
                );
              });
            })}
          </ul>
        ) : null}
        <TagEditor key={solution.id} solutionId={solution.id} takenColors={takenColors(groups)} />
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
