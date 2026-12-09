'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { imageUrls, parseSources, safeHttpUrl, SCALE_LABEL, splitPipe, TECH_LABEL } from '@/lib/solution-view';
import { labelFor, type TagOption } from '@/lib/use-tags';

// Bản in Portfolio (R-33). Không dùng flex cho khối bao nội dung: trình duyệt bỏ qua break-inside khi in.

export interface PortfolioSettings {
  title: string;
  creator: string;
  introduction: string;
  includeImages: boolean;
  includeSummaryTable: boolean;
  includeNotes: boolean;
}

export const DEFAULT_PORTFOLIO_SETTINGS: PortfolioSettings = {
  title: 'Portfolio giải pháp AI',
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

const SECTION_TITLE = 'mb-2 break-after-avoid text-xl font-bold';

interface ListProps {
  solutions: SolutionDTO[];
  domains: TagOption[];
}

function Cover({ solutions, domains, settings, exportedAt }: ListProps & { settings: PortfolioSettings; exportedAt: Date }) {
  const perDomain = new Map<string, number>();
  for (const { domain } of solutions) perDomain.set(domain, (perDomain.get(domain) ?? 0) + 1);
  return (
    <header className="break-after-page space-y-3 break-words">
      <h2 className="text-[clamp(1.75rem,1.5rem+1vw,2.5rem)] leading-tight font-bold">{settings.title}</h2>
      {settings.creator ? <p className="font-semibold">Đơn vị / người lập: {settings.creator}</p> : null}
      {settings.introduction ? <p className="whitespace-pre-line">{settings.introduction}</p> : null}
      <p>Ngày xuất: {EXPORT_DATE.format(exportedAt)}</p>
      <p>Tổng số giải pháp: {solutions.length}</p>
      <div className="break-inside-avoid">
        <h3 className="font-semibold">Phân bổ theo lĩnh vực</h3>
        <ul className="list-disc pl-5">
          {Array.from(perDomain, ([slug, count]) => (
            <li key={slug}>{labelFor(domains, slug)}: {count}</li>
          ))}
        </ul>
      </div>
    </header>
  );
}

function TableOfContents({ solutions }: { solutions: SolutionDTO[] }) {
  return (
    <section aria-label="Mục lục">
      <h2 className={SECTION_TITLE}>Mục lục</h2>
      <ol className="list-decimal pl-8 break-words">
        {solutions.map((solution) => <li key={solution.id}>{solution.title}</li>)}
      </ol>
    </section>
  );
}

const COLUMNS = [
  ['STT', 'w-[7%]'],
  ['Tên giải pháp', 'w-[19%]'],
  ['Lĩnh vực', 'w-[13%]'],
  ['Địa điểm', 'w-[13%]'],
  ['Công nghệ', 'w-[12%]'],
  ['Quy mô', 'w-[9%]'],
  ['Hiệu quả', 'w-[27%]'],
] as const;

/** Không dùng `ui/table`: khung cuộn ngang của nó có thể cắt cột trên giấy. */
function SummaryTable({ solutions, domains }: ListProps) {
  return (
    <section>
      <h2 className={SECTION_TITLE}>Bảng tổng hợp</h2>
      <div role="region" aria-label="Bảng tổng hợp" tabIndex={0} className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[42rem] table-fixed border-collapse text-sm print:min-w-0 print:text-xs">
          <thead>
            <tr>
              {COLUMNS.map(([label, width]) => (
                <th key={label} scope="col" className={`${width} border border-line p-1.5 text-left align-top break-words`}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {solutions.map((solution, index) => (
              <tr key={solution.id} className="break-inside-avoid">
                {[
                  index + 1,
                  solution.title,
                  labelFor(domains, solution.domain),
                  solution.location,
                  TECH_LABEL[solution.techType],
                  solution.scaleTier ? SCALE_LABEL[solution.scaleTier] : '—',
                  solution.impact,
                ].map((value, column) => (
                  <td key={COLUMNS[column][0]} className="border border-line p-1.5 align-top break-words">{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Field({ label, children, splittable = false }: { label: string; children: React.ReactNode; splittable?: boolean }) {
  return (
    <div className={splittable ? undefined : 'break-inside-avoid'}>
      <h4 className="break-after-avoid font-semibold">{label}</h4>
      {children}
    </div>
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

/** Không `loading="lazy"`: ảnh phải tải xong trước khi in. Ảnh lỗi thì ẩn hẳn. */
function PrintImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = React.useState(false);
  if (failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- URL ảnh tuỳ ý từ Sheet, không khai remotePatterns được.
    <img src={src} alt={alt} onError={() => setFailed(true)} className="block max-h-80 w-full break-inside-avoid object-contain" />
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

function ArticleHeader({ solution, domains, position }: { solution: SolutionDTO; domains: TagOption[]; position: number }) {
  const facts = [
    ['Lĩnh vực', labelFor(domains, solution.domain)],
    ['Công nghệ', TECH_LABEL[solution.techType]],
    ['Quy mô', solution.scaleTier ? SCALE_LABEL[solution.scaleTier] : null],
    ['Địa điểm', solution.location],
    ['Năm triển khai', solution.deployYear],
  ] as const;
  return (
    <header className="break-inside-avoid break-after-avoid break-words">
      <p className="text-sm text-ink-muted">Giải pháp {position}</p>
      <h3 className="text-lg font-bold">{solution.title}</h3>
      <dl className="text-sm">
        {facts.map(([label, value]) =>
          value ? (
            <div key={label}>
              <dt className="inline text-ink-muted">{label}: </dt>
              <dd className="inline">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </header>
  );
}

interface SolutionArticleProps {
  solution: SolutionDTO;
  domains: TagOption[];
  settings: PortfolioSettings;
  position: number;
}

function SolutionArticle({ solution, domains, settings, position }: SolutionArticleProps) {
  const metrics = splitPipe(solution.metrics);
  const images = settings.includeImages ? imageUrls(solution) : [];
  return (
    <article className="space-y-3 border-t border-line pt-4">
      <ArticleHeader solution={solution} domains={domains} position={position} />
      <TextField label="Tóm tắt" value={solution.summary} />
      {images.map((src, index) => (
        <PrintImage key={`${index}-${src}`} src={src} alt={`Ảnh ${index + 1}: ${solution.title}`} />
      ))}
      <TextField label="Phần cứng" value={solution.hardware || 'Không yêu cầu'} />
      <TextField label="Phần mềm" value={solution.software} />
      <TextField label="Lý do" value={solution.reason} />
      <Field label="Quy trình vận hành" splittable>
        {/* Nguồn không có dấu phân bước thống nhất: giữ nguyên văn, không tự tách hay đánh số lại. */}
        <p className="whitespace-pre-wrap break-words">{solution.operationDetails}</p>
      </Field>
      <TextField label="Hiệu quả" value={solution.impact} />
      {metrics.length > 0 ? (
        <Field label="Chỉ số">
          <ul className="list-disc pl-5 break-words tabular-nums">
            {metrics.map((metric, index) => <li key={index}>{metric}</li>)}
          </ul>
        </Field>
      ) : null}
      {/* DTO luôn mang internalNote: tắt tùy chọn thì không được đưa vào DOM dưới bất kỳ dạng nào. */}
      {settings.includeNotes ? <TextField label="Ghi chú nội bộ" value={solution.internalNote} /> : null}
      <Sources value={solution.sources} />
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
    <div className="space-y-8">
      <Cover solutions={solutions} domains={domains} settings={settings} exportedAt={exportedAt} />
      <TableOfContents solutions={solutions} />
      {settings.includeSummaryTable ? <SummaryTable solutions={solutions} domains={domains} /> : null}
      <section className="space-y-6">
        <h2 className={SECTION_TITLE}>Chi tiết giải pháp</h2>
        {solutions.map((solution, index) => (
          <SolutionArticle key={solution.id} solution={solution} domains={domains} settings={settings} position={index + 1} />
        ))}
      </section>
    </div>
  );
}
