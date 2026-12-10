import * as React from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { parseSources, safeHttpUrl, splitPipe, videoEmbed, type VideoEmbed } from '@/lib/solution-view';
import { SolutionSteps } from './solution-steps';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 max-w-[68ch]">
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      <div className="flex flex-col gap-2 leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{children}</div>
    </section>
  );
}

function ExternalLink({ href, label }: { href: string; label: string }) {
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

export function ContentSections({ solution }: { solution: SolutionDTO }) {
  const metrics = splitPipe(solution.metrics);
  const sources = parseSources(solution.sources);
  const videos = splitPipe(solution.videoUrl).map(safeHttpUrl).filter((url): url is string => url !== null).map(videoEmbed);
  return (
    <div className="flex flex-col gap-6">
      <Section title="Vấn đề"><p>{solution.reason}</p></Section>
      <Section title="Giải pháp"><SolutionSteps text={solution.operationDetails} /></Section>
      <Section title="Kết quả & hiệu quả">
        <p>{solution.impact}</p>
        {metrics.length > 0 ? <ul className="list-disc pl-5 tabular-nums">{metrics.map((metric) => <li key={metric}>{metric}</li>)}</ul> : null}
      </Section>
      <Section title="Phần cứng & phần mềm">
        <p>Phần cứng: {solution.hardware || 'Không yêu cầu'}</p>
        <p>Phần mềm: {solution.software}</p>
      </Section>
      {videos.length > 0 ? (
        <Section title="Video">
          {videos.map((video, index) => <Video key={video.src} video={video} label={`Video ${index + 1}`} />)}
        </Section>
      ) : null}
      <Section title="Nguồn">
        {sources.length === 0 ? <p>Chưa có nguồn.</p> : null}
        {sources.map((source) =>
          source.url ? <ExternalLink key={source.url} href={source.url} label={source.name} /> : <p key={source.name}>{source.name}</p>,
        )}
      </Section>
    </div>
  );
}
