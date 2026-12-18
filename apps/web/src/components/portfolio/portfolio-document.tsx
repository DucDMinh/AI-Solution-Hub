'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { CoverPlaceholder } from '@/components/library/cover-image';
import { imageUrls, parseSources, safeHttpUrl, SCALE_LABEL, splitPipe, TECH_LABEL } from '@/lib/solution-view';
import { labelFor, type TagOption } from '@/lib/use-tags';

// Bản in Portfolio A4 (R-33 / CR-031): mỗi tờ `.portfolio-sheet` theo mẫu
// docs/design-preview/codex-portfolio-print.html. Cỡ chữ/nền do CSS class quyết định;
// heading giữ semantic (bìa h2, tiêu đề giải pháp h3, nhãn field h4) cho test/a11y.

export interface PortfolioSettings {
  title: string;
  creator: string;
  introduction: string;
  includeImages: boolean;
  includeSummaryTable: boolean;
  includeNotes: boolean;
}

export const DEFAULT_PORTFOLIO_SETTINGS: PortfolioSettings = {
  title: 'Hồ sơ giải pháp AI',
  creator: '',
  introduction: '',
  includeImages: true,
  includeSummaryTable: true,
  includeNotes: false,
};

const EXPORT_DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const pad2 = (value: number) => String(value).padStart(2, '0');

function Masthead({ section }: { section: string }) {
  return (
    <header className="pf-mast">
      <strong className="pf-brand">AI Solutions Hub</strong>
      <span>{section}</span>
    </header>
  );
}

function SheetFooter({ title, date }: { title: string; date: string }) {
  return (
    <footer className="pf-foot">
      <span>{title}</span>
      <span>{date}</span>
    </footer>
  );
}

function Cover({ solutions, domains, settings, exportedAt }: {
  solutions: SolutionDTO[];
  domains: TagOption[];
  settings: PortfolioSettings;
  exportedAt: Date;
}) {
  const perDomain = new Map<string, number>();
  for (const { domain } of solutions) perDomain.set(domain, (perDomain.get(domain) ?? 0) + 1);
  const rows = Array.from(perDomain, ([slug, count]) => ({ label: labelFor(domains, slug), count }));
  const max = Math.max(1, ...rows.map((row) => row.count));
  const date = EXPORT_DATE.format(exportedAt);
  return (
    <section className="portfolio-sheet portfolio-cover">
      <header className="pf-hero">
        <p className="pf-brand">AI Solutions Hub</p>
        <h2>{settings.title}</h2>
        {settings.introduction ? <p className="pf-hero-intro">{settings.introduction}</p> : null}
      </header>
      <div className="pf-cover-main">
        <dl className="pf-facts pf-cover-facts">
          <div>
            <dt>Đơn vị / người lập</dt>
            <dd>{settings.creator || '—'}</dd>
          </div>
          <div>
            <dt>Ngày xuất</dt>
            <dd>{date}</dd>
          </div>
          <div>
            <dt>Tổng số giải pháp</dt>
            <dd>{pad2(solutions.length)}</dd>
          </div>
        </dl>
        <section className="pf-distribution">
          <h3>Phân bổ theo lĩnh vực</h3>
          <ul className="pf-domains">
            {rows.map((row) => (
              <li key={row.label} className="pf-domain">
                <span className="pf-domain-name">{row.label}</span>
                <span className="pf-domain-track">
                  <span className="pf-bar" style={{ width: `${(row.count / max) * 100}%` }} />
                </span>
                <strong className="pf-domain-count">{row.count}</strong>
              </li>
            ))}
          </ul>
        </section>
        <SheetFooter title={settings.title} date={date} />
      </div>
    </section>
  );
}

function TocSheet({ solutions, domains, settings, exportedAt }: {
  solutions: SolutionDTO[];
  domains: TagOption[];
  settings: PortfolioSettings;
  exportedAt: Date;
}) {
  const date = EXPORT_DATE.format(exportedAt);
  return (
    <section className="portfolio-sheet" aria-label="Mục lục">
      <Masthead section="Danh mục giải pháp" />
      <h2 className="pf-heading">Mục lục</h2>
      <ol className="pf-contents">
        {solutions.map((solution, index) => (
          <li key={solution.id} className="pf-toc-row">
            <b className="pf-toc-stt">{pad2(index + 1)}</b>
            <strong>{solution.title}</strong>
            <span className="pf-toc-domain">{labelFor(domains, solution.domain)}</span>
          </li>
        ))}
      </ol>
      {settings.includeSummaryTable ? <SummaryTable solutions={solutions} domains={domains} /> : null}
      <SheetFooter title={settings.title} date={date} />
    </section>
  );
}

const COLUMNS = [
  ['STT', '7%'],
  ['Tên giải pháp', '22%'],
  ['Lĩnh vực', '11%'],
  ['Địa điểm', '12%'],
  ['Công nghệ', '12%'],
  ['Quy mô', '8%'],
  ['Hiệu quả', '28%'],
] as const;

/** Không dùng `ui/table`: khung cuộn ngang của nó có thể cắt cột trên giấy. */
function SummaryTable({ solutions, domains }: { solutions: SolutionDTO[]; domains: TagOption[] }) {
  return (
    <section>
      <h2 className="pf-heading">Bảng tổng hợp</h2>
      <table className="pf-table">
        <colgroup>
          {COLUMNS.map(([label, width]) => <col key={label} style={{ width }} />)}
        </colgroup>
        <thead>
          <tr>
            {COLUMNS.map(([label]) => (
              <th key={label} scope="col">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {solutions.map((solution, index) => (
            <tr key={solution.id}>
              {[
                pad2(index + 1),
                solution.title,
                labelFor(domains, solution.domain),
                solution.location,
                TECH_LABEL[solution.techType],
                solution.scaleTier ? SCALE_LABEL[solution.scaleTier] : '—',
                solution.impact,
              ].map((value, column) => (
                <td key={COLUMNS[column][0]}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Field({ label, children, splittable = false }: { label: string; children: React.ReactNode; splittable?: boolean }) {
  return (
    <section className={splittable ? 'pf-field pf-field-splittable' : 'pf-field'}>
      <h4>{label}</h4>
      {children}
    </section>
  );
}

function TextField({ label, value }: { label: string; value: string | undefined }) {
  if (!value?.trim()) return null;
  return (
    <Field label={label}>
      <p className="whitespace-pre-line break-words">{value}</p>
    </Field>
  );
}

const printPlaceholderClass = 'break-inside-avoid border border-line';

/** Không `loading="lazy"`: ảnh phải tải xong trước khi in. */
function PrintImage({ src, alt, solution }: { src: string; alt: string; solution: SolutionDTO }) {
  const [failed, setFailed] = React.useState(false);
  if (failed) return <CoverPlaceholder solution={solution} className={printPlaceholderClass} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- URL ảnh tuỳ ý từ Sheet, không khai remotePatterns được.
    <img src={src} alt={alt} onError={() => setFailed(true)} className="pf-image" />
  );
}

/** Giấy không bấm được link nên in cả URL. Mục không có URL an toàn chỉ in chữ. */
function Sources({ value }: { value: string | undefined }) {
  const sources = parseSources(value);
  if (sources.length === 0) return null;
  return (
    <Field label="Nguồn" splittable>
      <ul className="list-disc pl-5">
        {sources.map((source, index) => (
          <li key={index} className="break-inside-avoid break-words">
            {source.url ? (
              <>
                {source.name && safeHttpUrl(source.name) !== source.url ? `${source.name}: ` : null}
                <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-block py-3 break-all text-brand underline print:py-0">
                  {source.url}
                </a>
              </>
            ) : source.name}
          </li>
        ))}
      </ul>
    </Field>
  );
}

interface SolutionArticleProps {
  solution: SolutionDTO;
  domains: TagOption[];
  settings: PortfolioSettings;
  position: number;
  exportedAt: Date;
}

function SolutionArticle({ solution, domains, settings, position, exportedAt }: SolutionArticleProps) {
  const date = EXPORT_DATE.format(exportedAt);
  const metrics = splitPipe(solution.metrics);
  const images = imageUrls(solution);
  const facts = [
    ['Lĩnh vực', labelFor(domains, solution.domain)],
    ['Công nghệ', TECH_LABEL[solution.techType]],
    ['Quy mô', solution.scaleTier ? SCALE_LABEL[solution.scaleTier] : null],
    ['Địa điểm', solution.location],
    ['Năm triển khai', solution.deployYear],
  ] as const;
  const hasResult = Boolean(solution.impact) || metrics.length > 0;
  return (
    <article className="portfolio-sheet portfolio-case">
      <Masthead section="Chi tiết giải pháp" />
      <div className="pf-case-title">
        <b className="pf-num">{pad2(position)}</b>
        <h3>{solution.title}</h3>
      </div>
      {solution.summary ? (
        <div className="pf-lead">
          <h4>Tóm tắt</h4>
          <span>{solution.summary}</span>
        </div>
      ) : null}
      <dl className="pf-facts">
        {facts.map(([label, value]) =>
          value ? (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {hasResult ? (
        <section className="pf-result">
          {solution.impact ? (
            <>
              <h4>Hiệu quả</h4>
              <p>{solution.impact}</p>
            </>
          ) : null}
          {metrics.length > 0 ? (
            <>
              <h4>Chỉ số</h4>
              <ul className="pf-metrics">
                {metrics.map((metric, index) => <li key={index}>{metric}</li>)}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
      {settings.includeImages ? (
        <div className="pf-images">
          {images.length > 0 ? images.map((src, index) => (
            <PrintImage key={`${index}-${src}`} solution={solution} src={src} alt={`Ảnh ${index + 1}: ${solution.title}`} />
          )) : <CoverPlaceholder solution={solution} className={printPlaceholderClass} />}
        </div>
      ) : null}
      <div className="pf-pair">
        <TextField label="Phần cứng" value={solution.hardware || 'Không yêu cầu'} />
        <TextField label="Phần mềm" value={solution.software} />
      </div>
      <TextField label="Lý do" value={solution.reason} />
      {solution.operationDetails?.trim() ? (
        <Field label="Quy trình vận hành" splittable>
          {/* Nguồn không có dấu phân bước thống nhất: giữ nguyên văn, không tự tách hay đánh số lại. */}
          <p className="pf-operation whitespace-pre-wrap break-words">{solution.operationDetails}</p>
        </Field>
      ) : null}
      {/* DTO luôn mang internalNote: tắt tùy chọn thì không đưa vào DOM; note toàn khoảng trắng thì không tạo khối nền rỗng. */}
      {settings.includeNotes && solution.internalNote?.trim() ? (
        <div className="pf-note">
          <TextField label="Ghi chú nội bộ" value={solution.internalNote} />
        </div>
      ) : null}
      <Sources value={solution.sources} />
      <SheetFooter title={settings.title} date={date} />
    </article>
  );
}

export function PortfolioDocument({ solutions, domains, settings, exportedAt }: {
  solutions: SolutionDTO[]; // đã đủ điều kiện, đúng thứ tự in
  domains: TagOption[];
  settings: PortfolioSettings;
  exportedAt: Date;
}): React.JSX.Element {
  return (
    <div className="portfolio-doc">
      <Cover solutions={solutions} domains={domains} settings={settings} exportedAt={exportedAt} />
      <TocSheet solutions={solutions} domains={domains} settings={settings} exportedAt={exportedAt} />
      {solutions.map((solution, index) => (
        <SolutionArticle
          key={solution.id}
          solution={solution}
          domains={domains}
          settings={settings}
          position={index + 1}
          exportedAt={exportedAt}
        />
      ))}
    </div>
  );
}
