import * as React from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { formatUpdated } from '@/components/library/solution-card';
import { parseSources, safeHttpUrl, splitPipe, videoEmbed, type VideoEmbed, SCALE_LABEL, TECH_LABEL, imageUrls } from '@/lib/solution-view';
import { MediaGallery } from './media-gallery';
import { SolutionSteps } from './solution-steps';

/** Khối có tiêu đề trong một tab; nội dung rỗng thì ẩn cả khối (mục Ánh xạ trường). */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 max-w-[68ch] flex-col gap-2">
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      <div className="flex flex-col gap-2 leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{children}</div>
    </section>
  );
}

export function ExternalLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center gap-1 self-start font-semibold text-brand">
      <span className="min-w-0">{label}</span>
      <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
    </a>
  );
}

function Video({ video, label }: { video: VideoEmbed; label: string }) {
  if (video.kind === 'youtube') {
    return <iframe src={video.src} title={label} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" className="aspect-video w-full rounded-[var(--radius-lg)] border-0" />;
  }
  if (video.kind === 'file') {
    return <video src={video.src} controls preload="metadata" aria-label={label} className="aspect-video w-full rounded-[var(--radius-lg)] bg-black" />;
  }
  return <ExternalLink href={video.src} label={label} />;
}

/** Tab Tổng quan: giới thiệu, vấn đề, kết quả (impact + metrics) và thư viện ảnh có lightbox. */
export function OverviewBody({ solution }: { solution: SolutionDTO }) {
  const metrics = splitPipe(solution.metrics);
  const images = imageUrls(solution);
  return (
    <div className="flex flex-col gap-6">
      {images.length > 0 ? <MediaGallery key={solution.id} images={images} title={solution.title} /> : null}
      {solution.summary ? <Section title="Giới thiệu"><p>{solution.summary}</p></Section> : null}
      {solution.reason ? <Section title="Vấn đề"><p>{solution.reason}</p></Section> : null}
      {solution.impact || metrics.length > 0 ? (
        <Section title="Kết quả & hiệu quả">
          {solution.impact ? <p>{solution.impact}</p> : null}
          {metrics.length > 0 ? <ul className="list-disc pl-5 tabular-nums">{metrics.map((metric) => <li key={metric}>{metric}</li>)}</ul> : null}
        </Section>
      ) : null}
    </div>
  );
}

/** Tab Tính năng: các bước giải pháp (CR-038), phần cứng (có câu thay thế) và phần mềm. */
export function FeaturesBody({ solution }: { solution: SolutionDTO }) {
  return (
    <div className="flex flex-col gap-6">
      {solution.operationDetails ? <Section title="Giải pháp"><SolutionSteps text={solution.operationDetails} /></Section> : null}
      <Section title="Phần cứng">
        <p>{solution.hardware || 'Không yêu cầu'}</p>
      </Section>
      {solution.software ? <Section title="Phần mềm"><p>{solution.software}</p></Section> : null}
    </div>
  );
}

/** Tab Nguồn & video: nguồn chỉ mở link http/https; video nhúng YouTube hoặc file mp4, còn lại là link. */
export function SourcesBody({ solution }: { solution: SolutionDTO }) {
  const sources = parseSources(solution.sources);
  const videos = splitPipe(solution.videoUrl).map(safeHttpUrl).filter((url): url is string => url !== null).map(videoEmbed);
  return (
    <div className="flex flex-col gap-6">
      <Section title="Nguồn">
        {sources.length === 0 ? <p>Chưa có nguồn.</p> : null}
        {sources.map((source) =>
          source.url ? <ExternalLink key={source.url} href={source.url} label={source.name} /> : <p key={source.name}>{source.name}</p>,
        )}
      </Section>
      {videos.length > 0 ? (
        <Section title="Video">
          {videos.map((video, index) => <Video key={video.src} video={video} label={`Video ${index + 1}`} />)}
        </Section>
      ) : null}
    </div>
  );
}

interface InfoRow {
  label: string;
  value: React.ReactNode;
}

/** Khối phụ "Thông tin khác": dòng rỗng bị ẩn. */
export function InfoRows({ solution, domainLabel }: { solution: SolutionDTO; domainLabel: string }) {
  const sources = parseSources(solution.sources);
  const rows: InfoRow[] = [
    { label: 'Nguồn', value: sources.length > 0 ? sources.map((source) => source.name).join(', ') : null },
    { label: 'Công nghệ', value: TECH_LABEL[solution.techType] },
    { label: 'Quy mô', value: solution.scaleTier ? SCALE_LABEL[solution.scaleTier] : null },
    { label: 'Cập nhật lần cuối', value: formatUpdated(solution.updatedAt) },
    { label: 'Danh mục', value: domainLabel },
  ];
  const shown = rows.filter((row) => Boolean(row.value));
  if (shown.length === 0) return null;
  return (
    <section aria-label="Thông tin khác" className="flex flex-col gap-2 border-t border-line pt-4">
      <h3 className="text-sm font-bold text-ink">Thông tin khác</h3>
      <dl className="flex flex-col gap-2.5 text-[0.8125rem]">
        {shown.map((row) => (
          <div key={row.label} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2">
            <dt className="text-brand-ink">{row.label}</dt>
            <dd className="min-w-0 break-words text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
