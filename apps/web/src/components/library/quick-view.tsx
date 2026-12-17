'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Check, X } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import type { LibraryQuery, LibraryView } from '@/lib/library-query';
import { imageUrls, parseSources, splitPipe, TECH_LABEL, type SourceLink } from '@/lib/solution-view';
import { labelFor, type TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { CoverImage } from './cover-image';
import { PickButtons, type TextLabels } from './pick-buttons';
import { SolutionTags, detailHref, formatUpdated } from './solution-card';
import type { OpenQuickView } from './use-quick-view';

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';

/** Dưới xl bảng phủ lên: Tab vòng trong bảng, không lọt ra danh sách phía sau (R-55). */
function trapTab(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE));
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === event.currentTarget)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

interface InfoRow {
  label: string;
  value: React.ReactNode;
}

/** Dòng rỗng (không có trường thật) được ẩn, không hiện "—". */
function InfoRows({ rows }: { rows: InfoRow[] }) {
  const shown = rows.filter((row) => Boolean(row.value));
  if (shown.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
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

function SourcesValue({ sources }: { sources: SourceLink[] }) {
  return (
    <span className="flex flex-col gap-1">
      {sources.map((source, index) => (source.url
        ? <a key={`${index}-${source.name}`} href={source.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-brand underline-offset-2 hover:underline">{source.name}</a>
        : <span key={`${index}-${source.name}`}>{source.name}</span>))}
    </span>
  );
}

/** Kết quả & hiệu quả: từng mục của `metrics`; không có thì hiện `impact` (bắt buộc có). */
function Outcomes({ solution }: { solution: SolutionDTO }) {
  const metrics = splitPipe(solution.metrics);
  const items = metrics.length > 0 ? metrics : [solution.impact];
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-bold text-ink">Kết quả &amp; hiệu quả</h3>
      <ul className="flex flex-col gap-2 text-[0.8125rem] text-ink-soft">
        {items.map((item, index) => (
          <li key={`${index}-${item}`} className="flex items-start gap-2">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
            <span className="min-w-0 break-words">{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface BodyProps {
  solution: SolutionDTO;
  domains: TagOption[];
}

/** Lưới: tiêu đề + tim, thẻ, mô tả, kết quả, năm triển khai, thông tin khác. */
function GridBody({ solution, query, domains, tagLabels, onToggleTag }: BodyProps & {
  query: LibraryQuery; tagLabels: TagOption[]; onToggleTag: (slug: string) => void;
}) {
  const sources = parseSources(solution.sources);
  return (
    <div className="flex flex-col gap-3 px-5 pt-4 pb-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[1.3125rem] leading-snug font-bold text-ink">{solution.title}</h2>
        <PickButtons solution={solution} variant="square" buttons={['like']} holdFocus />
      </div>
      <SolutionTags solution={solution} query={query} domains={domains} tagLabels={tagLabels} onToggleTag={onToggleTag} />
      <p className="text-[0.8125rem] leading-relaxed text-ink-soft">{solution.summary}</p>
      <Outcomes solution={solution} />
      <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] bg-lav p-3 text-xs">
        {solution.deployYear ? (
          <div><p className="text-brand-ink">Năm triển khai</p><p className="mt-0.5 text-sm font-bold text-ink">{solution.deployYear}</p></div>
        ) : null}
        <div><p className="text-brand-ink">Cập nhật lần cuối</p><p className="mt-0.5 text-sm font-bold text-ink">{formatUpdated(solution.updatedAt)}</p></div>
      </div>
      <InfoRows rows={[
        { label: 'Danh mục', value: labelFor(domains, solution.domain) },
        { label: 'Công nghệ', value: TECH_LABEL[solution.techType] },
        { label: 'Địa điểm', value: solution.location },
        { label: 'Nguồn', value: sources.length > 0 ? <SourcesValue sources={sources} /> : null },
        { label: 'Phần cứng', value: solution.hardware },
      ]} />
    </div>
  );
}

/** Danh sách: lĩnh vực, tiêu đề, mô tả, kết quả và bảng thông tin như mẫu 3 (không có tim, không có năm). */
function ListBody({ solution, domains }: BodyProps) {
  const sources = parseSources(solution.sources);
  return (
    <div className="flex flex-col gap-3 px-6 pt-5 pb-4">
      <Badge variant="secondary" className="w-fit max-w-full [overflow-wrap:anywhere]">{labelFor(domains, solution.domain)}</Badge>
      <h2 className="text-xl leading-snug font-bold text-ink">{solution.title}</h2>
      <p className="text-[0.8125rem] leading-relaxed text-ink-soft">{solution.summary}</p>
      <Outcomes solution={solution} />
      <InfoRows rows={[
        { label: 'Danh mục', value: labelFor(domains, solution.domain) },
        { label: 'Địa điểm', value: solution.location },
        { label: 'Nguồn', value: sources.length > 0 ? <SourcesValue sources={sources} /> : null },
        { label: 'Cập nhật', value: formatUpdated(solution.updatedAt) },
        { label: 'Phần cứng', value: solution.hardware },
      ]} />
    </div>
  );
}

function QuickCover({ solution, tall }: { solution: SolutionDTO; tall: boolean }) {
  const src = imageUrls(solution)[0];
  if (!src) return null;
  return (
    <div className={cn('overflow-hidden bg-surface-sage', tall ? 'h-[13.625rem]' : 'h-[12.25rem]')}>
      <CoverImage key={src} src={src} alt={solution.title} className="h-full" />
    </div>
  );
}

/** Nút đóng: đè lên ảnh khi có ảnh; không có ảnh thì nằm riêng một hàng để không chồng nút Thích. */
function CloseButton({ overImage, onClose }: { overImage: boolean; onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Đóng xem nhanh"
      className={cn(
        'grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-brand',
        overImage ? 'absolute top-3 right-3 z-10 bg-black/55 text-white hover:bg-black/70 focus-visible:outline-white' : 'text-ink-muted hover:bg-lav',
      )}
    >
      <X aria-hidden="true" className="size-5" />
    </button>
  );
}

/** "Xem đầy đủ" là liên kết thật tới trang đầy đủ; Shortlist dùng nhãn chữ theo ngữ cảnh lưới hoặc danh sách. */
function QuickFooter({ solution, query, textLabels, list }: { solution: SolutionDTO; query: LibraryQuery; textLabels: TextLabels; list: boolean }) {
  return (
    <div className={cn('border-t border-line p-4', list ? 'flex flex-row items-stretch gap-3' : 'flex flex-col gap-2')}>
      <Link
        href={detailHref(solution, query)}
        className={cn(
          'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-pill)] bg-[image:var(--grad)] px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-brand',
          list && 'flex-1',
        )}
      >
        Xem đầy đủ <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
      <PickButtons solution={solution} variant="text" buttons={['shortlist']} textLabels={textLabels} holdFocus />
    </div>
  );
}

export interface QuickViewProps {
  open: OpenQuickView | null;
  /** Từ xl bảng nằm cạnh danh sách, không có nền mờ; dưới đó phủ lên và giữ focus. */
  wide: boolean;
  view: LibraryView;
  query: LibraryQuery;
  domains: TagOption[];
  tagLabels: TagOption[];
  onToggleTag: (slug: string) => void;
  onClose: () => void;
}

/** Bảng xem nhanh (R-55): cạnh danh sách từ xl, phủ lên kèm nền mờ dưới xl; dữ liệu là bài đang có trong danh sách. */
export function QuickView({ open, wide, view, query, domains, tagLabels, onToggleTag, onClose }: QuickViewProps) {
  const panelRef = React.useRef<HTMLElement>(null);
  const solutionId = open?.solution.id;
  const manual = open?.manual ?? false;
  React.useEffect(() => {
    if (manual) panelRef.current?.focus({ preventScroll: true });
  }, [manual, solutionId]);
  if (!open) return null;

  const { solution } = open;
  const list = view === 'list';
  const hasImage = imageUrls(solution).length > 0;
  const textLabels: TextLabels = list ? 'save' : 'list';
  return (
    <>
      {wide ? null : <div aria-hidden="true" data-testid="quick-view-backdrop" onClick={onClose} className="fixed inset-0 z-[14] bg-black/40 print:hidden" />}
      <aside
        ref={panelRef}
        data-quick-view
        tabIndex={-1}
        role={wide ? undefined : 'dialog'}
        aria-modal={wide ? undefined : true}
        aria-label={`Xem nhanh: ${solution.title}`}
        onKeyDown={wide ? undefined : trapTab}
        className={cn(
          'fixed inset-y-0 right-0 z-[15] flex w-[min(25rem,100%)] flex-col overflow-hidden border-l border-line bg-surface-soft shadow-md outline-none print:hidden',
          'xl:sticky xl:top-[71px] xl:right-auto xl:bottom-auto xl:z-auto xl:h-[calc(100dvh-82px)] xl:w-[21.5625rem] xl:shrink-0 xl:rounded-[var(--radius-2xl)] xl:border xl:shadow-xs',
          list && 'xl:w-[22.5rem] min-[1440px]:w-[25.9375rem]',
        )}
      >
        <div className={hasImage ? undefined : 'flex justify-end px-2 pt-2'}>
          <CloseButton overImage={hasImage} onClose={onClose} />
        </div>
        <div key={solution.id} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <QuickCover solution={solution} tall={!list} />
          {list
            ? <ListBody solution={solution} domains={domains} />
            : <GridBody solution={solution} query={query} domains={domains} tagLabels={tagLabels} onToggleTag={onToggleTag} />}
        </div>
        <QuickFooter solution={solution} query={query} textLabels={textLabels} list={list} />
      </aside>
    </>
  );
}
