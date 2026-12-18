'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { CoverImage } from '@/components/library/cover-image';
import { PickButtons } from '@/components/library/pick-buttons';
import { formatUpdated } from '@/components/library/solution-card';
import { TagDot } from '@/components/tags/tag-dot';
import { TagEditor } from '@/components/tags/tag-editor';
import { Badge } from '@/components/ui/badge';
import { FEASIBILITY, imageUrls, parseSources, splitPipe, STATUS } from '@/lib/solution-view';
import { findTag, labelFor, resolveTag, takenColors, tagOptions, useTagGroups } from '@/lib/use-tags';
import { ExternalLink } from './content-sections';

interface DetailHeaderProps {
  solution: SolutionDTO;
  titleId?: string;
  /** Đo khi tiêu đề cuộn khỏi đỉnh bảng: thanh gọn dính hiện theo đó. */
  titleRef?: React.Ref<HTMLHeadingElement>;
  onClose?: () => void;
}

/** Đầu bảng: ảnh đầu, nhãn, tiêu đề + tim/Đã đọc, tóm tắt, lĩnh vực/thẻ, "Mở nguồn", rút gọn, dải thông tin. */
export function DetailHeader({ solution, titleId, titleRef, onClose }: DetailHeaderProps) {
  const groups = useTagGroups();
  const allTags = tagOptions(groups, 'device_tag', 'custom_tag');
  const tagEntries: Array<['device_tag' | 'custom_tag', string]> = [
    ...[...new Set(splitPipe(solution.tags))].map((slug): ['device_tag' | 'custom_tag', string] => ['device_tag', slug]),
    ...[...new Set(splitPipe(solution.customTags))].map((slug): ['device_tag' | 'custom_tag', string] => ['custom_tag', slug]),
  ];
  const domainOptions = tagOptions(groups, 'domain');
  const domainTag = findTag(domainOptions, solution.domain);
  const firstSource = parseSources(solution.sources).find((source) => source.url);
  const banner = imageUrls(solution)[0];
  const feasibility = FEASIBILITY[solution.feasibility];
  const status = STATUS[solution.status];
  const info: [string, string][] = [
    ['Địa điểm', solution.location],
    ['Cập nhật', formatUpdated(solution.updatedAt)],
    ['Năm triển khai', solution.deployYear],
  ].filter((row): row is [string, string] => Boolean(row[1]));
  return (
    <header className="mb-6 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap gap-2">
          <Badge variant={status.variant}>{status.label}</Badge>
          {solution.isArchived ? <Badge variant="danger">Thiếu khỏi Sheet</Badge> : null}
        </div>
        {onClose ? (
          <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-lav">
            <X aria-hidden="true" className="size-5" />
          </button>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-[var(--radius-xl)]">
        <CoverImage solution={solution} src={banner} className="max-h-64" />
      </div>
      <div className="flex items-start gap-3">
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className="min-w-0 flex-1 text-2xl leading-tight font-bold text-ink outline-none">{solution.title}</h2>
        <PickButtons solution={solution} variant="square" buttons={['like', 'read']} />
      </div>
      {solution.summary ? <p className="max-w-[68ch] leading-relaxed whitespace-pre-wrap text-ink-muted">{solution.summary}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {solution.domain ? (
          <>
            <span className="text-sm text-ink-muted">Lĩnh vực</span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft">
              <TagDot color={domainTag?.colorHex} />
              {labelFor(domainOptions, solution.domain)}
            </span>
          </>
        ) : null}
        <Badge variant={feasibility.variant}>{feasibility.label}</Badge>
        {tagEntries.length > 0 ? (
          <ul aria-label="Thẻ" className="flex min-w-0 flex-wrap gap-2">
            {tagEntries.map(([key, slug]) => {
              const tag = findTag(tagOptions(groups, key), slug) ?? findTag(allTags, slug);
              return (
                <li key={`${key}:${slug}`} className="max-w-full">
                  <Badge variant="outline" className="max-w-full gap-1.5 [overflow-wrap:anywhere]">
                    <TagDot color={resolveTag(groups, slug)?.colorHex} />
                    {tag?.displayLabel ?? slug}
                  </Badge>
                </li>
              );
            })}
          </ul>
        ) : null}
        <TagEditor key={solution.id} solutionId={solution.id} takenColors={takenColors(groups)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {firstSource?.url ? <ExternalLink href={firstSource.url} label="Mở nguồn" /> : null}
        <PickButtons solution={solution} variant="toggle" buttons={['shortlist']} showLabel />
      </div>
      {info.length > 0 ? (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {info.map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-[var(--radius-lg)] border border-line bg-surface p-3">
              <dt className="text-xs text-ink-muted">{label}</dt>
              <dd className="mt-1 text-sm leading-normal font-semibold whitespace-pre-wrap">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </header>
  );
}
