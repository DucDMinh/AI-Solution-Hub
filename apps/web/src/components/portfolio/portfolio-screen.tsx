'use client';

import * as React from 'react';
import { flushSync } from 'react-dom';
import { Folder, Printer } from 'lucide-react';
import type { SolutionDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { usePicks } from '@/components/layout/picks-provider';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAllSolutions } from '@/lib/fetch-all-solutions';
import { isPortfolioEligible } from '@/lib/portfolio-eligibility';
import { visibleSelection } from '@/lib/portfolio-presets';
import { useResource } from '@/lib/use-resource';
import { tagOptions, useTagGroups } from '@/lib/use-tags';
import { DEFAULT_PORTFOLIO_SETTINGS, PortfolioDocument, type PortfolioSettings } from './portfolio-document';
import { PortfolioSelection } from './portfolio-selection';
import { PortfolioSettingsForm } from './portfolio-settings';
import { useFitScale } from './use-fit-scale';

const IMAGE_WAIT_MS = 8_000;

/** Chờ mọi ảnh tải xong hoặc lỗi; ảnh treo không được chặn việc in mãi. */
function imagesSettled(root: HTMLElement): Promise<unknown> {
  const pending = Array.from(root.querySelectorAll('img'))
    .filter((image) => !image.complete)
    .map(
      (image) =>
        new Promise((resolve) => {
          image.addEventListener('load', resolve, { once: true });
          image.addEventListener('error', resolve, { once: true });
        }),
    );
  if (pending.length === 0) return Promise.resolve();
  const timeout = new Promise((resolve) => window.setTimeout(resolve, IMAGE_WAIT_MS));
  return Promise.race([Promise.all(pending), timeout]);
}

function usePrint() {
  const documentRef = React.useRef<HTMLElement>(null);
  const [exportedAt, setExportedAt] = React.useState(() => new Date());
  const [preparing, setPreparing] = React.useState(false);

  // `beforeprint` chạy cho cả nút in lẫn Ctrl+P, nên ngày xuất luôn là ngày in.
  React.useEffect(() => {
    const stamp = () => flushSync(() => setExportedAt(new Date()));
    window.addEventListener('beforeprint', stamp);
    return () => window.removeEventListener('beforeprint', stamp);
  }, []);

  const print = async () => {
    const root = documentRef.current;
    if (!root) return;
    setPreparing(true);
    await imagesSettled(root);
    setPreparing(false);
    // Đã rời màn trong lúc chờ thì không in màn khác.
    if (!root.isConnected) return;
    window.print();
  };

  return { documentRef, exportedAt, preparing, print };
}

/** Ô chỉ có khoảng trắng coi như bỏ trống; tên trống thì dùng tên mặc định. */
function printableSettings(settings: PortfolioSettings): PortfolioSettings {
  return {
    ...settings,
    title: settings.title.trim() || DEFAULT_PORTFOLIO_SETTINGS.title,
    creator: settings.creator.trim(),
    introduction: settings.introduction.trim() ? settings.introduction : '',
  };
}

/** Giải pháp đã chọn theo đúng thứ tự in; id không còn trong eligible thì bỏ qua. */
function chosenSolutions(portfolio: readonly string[], eligible: SolutionDTO[]): SolutionDTO[] {
  const byId = new Map(eligible.map((solution) => [solution.id, solution]));
  return visibleSelection(portfolio, eligible).flatMap((id) => byId.get(id) ?? []);
}

interface PortfolioBuilderProps {
  eligible: SolutionDTO[];
  chosen: SolutionDTO[];
  documentRef: ReturnType<typeof usePrint>['documentRef'];
  exportedAt: Date;
}

function PortfolioBuilder({ eligible, chosen, documentRef, exportedAt }: PortfolioBuilderProps) {
  const domains = tagOptions(useTagGroups(), 'domain');
  const { portfolio, setPortfolio } = usePicks();
  // Chỉ giữ trong state: mỗi lần mở màn ghi chú nội bộ lại tắt.
  const [settings, setSettings] = React.useState(DEFAULT_PORTFOLIO_SETTINGS);
  useFitScale(documentRef);
  // Hai cột từ 1101px: cấu hình bên trái, xem trước A4 bên phải. In thì một cột (print:block) để tờ A4 không bị hẹp.
  return (
    <div className="grid items-start gap-3.5 print:block min-[1101px]:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3.5 print:hidden">
        <PortfolioSettingsForm settings={settings} onChange={setSettings} />
        <PortfolioSelection eligible={eligible} domains={domains} selectedIds={portfolio} onChange={setPortfolio} />
      </div>
      {/* Canvas preview tờ A4 (CR-031): mỗi tờ .portfolio-sheet trong .portfolio-preview. Khung panel nằm ngay trên section để giữ thứ tự khối; khi in thì bỏ khung. */}
      <section
        ref={documentRef}
        aria-label="Xem trước bản in"
        className="portfolio-preview min-w-0 rounded-[var(--radius-lg)] border border-line shadow-sm print:border-0 print:shadow-none"
      >
        {chosen.length === 0 ? (
          <p className="text-ink-muted print:hidden">Chọn giải pháp để xem trước.</p>
        ) : (
          <PortfolioDocument solutions={chosen} domains={domains} settings={printableSettings(settings)} exportedAt={exportedAt} />
        )}
      </section>
    </div>
  );
}

export function PortfolioScreen() {
  const list = useResource('portfolio', () => fetchAllSolutions('feasibility=feasible'));
  const { portfolio, portfolioReady, setPortfolio } = usePicks();
  const { documentRef, exportedAt, preparing, print } = usePrint();
  const data = list.status === 'ready' ? list.data : undefined;
  const eligible = React.useMemo(() => data?.filter(isPortfolioEligible), [data]);

  // Chỉ dọn sau khi tải thành công và đã đọc xong storage; đang tải hay lỗi thì giữ nguyên.
  React.useEffect(() => {
    if (!eligible || !portfolioReady) return;
    const kept = visibleSelection(portfolio, eligible);
    if (kept.length !== portfolio.length) setPortfolio(kept);
  }, [eligible, portfolio, portfolioReady, setPortfolio]);

  const builderReady = eligible !== undefined && portfolioReady && eligible.length > 0;
  const chosen = eligible && portfolioReady ? chosenSolutions(portfolio, eligible) : [];

  let body: React.ReactNode;
  if (list.status === 'error') {
    body = <ErrorCallout message="Không tải được giải pháp khả thi." onRetry={list.reload} />;
  } else if (!eligible || !portfolioReady) {
    body = <Skeleton data-testid="portfolio-skeleton" className="h-64 w-full" />;
  } else if (eligible.length === 0) {
    body = <EmptyState icon={Folder} title="Chưa có giải pháp khả thi" description="Đánh giá giải pháp là Khả thi để đưa vào hồ sơ giải pháp." />;
  } else {
    body = <PortfolioBuilder eligible={eligible} chosen={chosen} documentRef={documentRef} exportedAt={exportedAt} />;
  }

  return (
    <>
      <div className="print:hidden">
        <PageHead
          title="Hồ sơ giải pháp"
          description="Chọn giải pháp khả thi, xem trước rồi in hoặc lưu PDF."
          action={builderReady ? (
            <Button onClick={() => void print()} disabled={chosen.length === 0 || preparing}>
              <Printer aria-hidden="true" className="size-4" /> {preparing ? 'Đang chuẩn bị ảnh…' : 'In / Lưu PDF'}
            </Button>
          ) : null}
        />
      </div>
      {body}
    </>
  );
}
