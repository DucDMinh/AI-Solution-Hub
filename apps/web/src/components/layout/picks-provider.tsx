'use client';

import * as React from 'react';
import type { EvaluationPatch, SolutionDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { useToast } from '@/components/common/toast-provider';
import { apiEnvelope } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { useSolutionEdits } from '@/lib/use-solution-edits';

const PORTFOLIO_KEY = 'aih.portfolioPicks';

interface Picks {
  shortlist: ReadonlySet<string>;
  /** false khi chưa tải xong shortlist từ server. */
  ready: boolean;
  /** true khi tải shortlist thất bại; gọi `reload` để thử lại. */
  failed: boolean;
  reload: () => void;
  likedCount: number | undefined;
  toggleShortlist: (solution: SolutionDTO) => void;
  toggleLike: (solution: SolutionDTO) => void;
  pendingPicks: ReturnType<typeof useSolutionEdits>['pendingPicks'];
  order: ReturnType<typeof useSolutionEdits>['order'];
  withEdits: (solution: SolutionDTO, fetchedBefore: number) => SolutionDTO;
  saveEvaluation: (id: string, patch: EvaluationPatch) => Promise<SolutionDTO>;
  /** Id theo thứ tự chọn. */
  portfolio: readonly string[];
  /** false khi chưa đọc xong localStorage; chỉ đổi lựa chọn sau khi true, nếu không lần đọc sẽ đè mất. */
  portfolioReady: boolean;
  setPortfolio: (ids: readonly string[]) => void;
}

const PicksContext = React.createContext<Picks | null>(null);

export function usePicks(): Picks {
  const picks = React.useContext(PicksContext);
  if (!picks) throw new Error('usePicks phải dùng bên trong PicksProvider.');
  return picks;
}

export function ShortlistErrorNotice() {
  const { failed, reload } = usePicks();
  if (!failed) return null;
  return (
    <div className="mb-4">
      <ErrorCallout message="Không tải được danh sách rút gọn." onRetry={reload} />
    </div>
  );
}

/** Danh sách tối đa 100 mục chỉ dùng cho số đếm, không quyết định nút trên một thẻ. */
function useShortlist({ order, saved, pendingPicks }: ReturnType<typeof useSolutionEdits>) {
  const server = useResource('shortlist', async () => {
    const fetchedBefore = order.current;
    const page = await apiEnvelope<{ data: SolutionDTO[] }>('/api/solutions?shortlisted=true&pageSize=100');
    return { ids: page.data.map((solution) => solution.id), fetchedBefore };
  });
  const data = server.status === 'ready' ? server.data : undefined;
  const shortlist = React.useMemo(() => {
    const ids = new Set(data?.ids);
    const setPicked = (id: string, picked: boolean) => {
      if (picked) ids.add(id);
      else ids.delete(id);
    };
    for (const [id, fields] of saved) {
      const field = fields.isShortlisted;
      if (field && field.order > (data?.fetchedBefore ?? 0)) setPicked(id, field.value);
    }
    for (const [id, picks] of pendingPicks) {
      if (picks.isShortlisted !== undefined) setPicked(id, picks.isShortlisted);
    }
    return ids;
  }, [data, pendingPicks, saved]);
  return { server, shortlist };
}

/** Storage bị chặn hoặc giá trị hỏng thì coi như chưa chọn gì. */
function readStoredPortfolio(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(PORTFOLIO_KEY) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return [...new Set(stored.filter((id): id is string => typeof id === 'string'))];
  } catch {
    return [];
  }
}

/** Lựa chọn Portfolio: nhớ trên trình duyệt, không lên server. */
function usePortfolioPicks() {
  const [portfolio, setIds] = React.useState<readonly string[]>([]);
  const [portfolioReady, setReady] = React.useState(false);

  // Đọc trong effect để HTML server và lần render đầu ở client giống nhau.
  React.useEffect(() => {
    setIds(readStoredPortfolio());
    setReady(true);
  }, []);

  React.useEffect(() => {
    // Chưa đọc xong mà ghi sẽ xoá lựa chọn đã lưu.
    if (!portfolioReady) return;
    try {
      window.localStorage.setItem(PORTFOLIO_KEY, JSON.stringify(portfolio));
    } catch {
      // Storage bị chặn hoặc đầy: lựa chọn vẫn còn trong bộ nhớ của phiên.
    }
  }, [portfolio, portfolioReady]);

  const setPortfolio = React.useCallback((ids: readonly string[]) => setIds([...new Set(ids)]), []);

  return { portfolio, portfolioReady, setPortfolio };
}

export function PicksProvider({ children }: { children: React.ReactNode }) {
  const edits = useSolutionEdits();
  const { server, shortlist } = useShortlist(edits);
  const liked = useResource('liked-count', async () => {
    const result = await apiEnvelope<{ data: SolutionDTO[]; pagination?: { total: number } }>('/api/solutions?liked=true&pageSize=1');
    return result.pagination?.total;
  });
  const portfolioPicks = usePortfolioPicks();
  const toast = useToast();

  async function toggle(solution: SolutionDTO, field: 'isLiked' | 'isShortlisted') {
    try {
      if (await edits.togglePick(solution, field) && field === 'isLiked') liked.refresh();
    } catch {
      toast(field === 'isLiked'
        ? 'Không lưu được trạng thái Thích. Thử lại sau.'
        : 'Không lưu được danh sách rút gọn. Thử lại sau.');
    }
  }

  const value: Picks = {
    ...portfolioPicks,
    order: edits.order,
    pendingPicks: edits.pendingPicks,
    withEdits: edits.withEdits,
    saveEvaluation: edits.saveEvaluation,
    shortlist,
    ready: server.status === 'ready',
    failed: server.status === 'error',
    reload: server.reload,
    likedCount: liked.status === 'ready' ? liked.data : undefined,
    toggleShortlist: (solution) => void toggle(solution, 'isShortlisted'),
    toggleLike: (solution) => void toggle(solution, 'isLiked'),
  };

  return <PicksContext.Provider value={value}>{children}</PicksContext.Provider>;
}
