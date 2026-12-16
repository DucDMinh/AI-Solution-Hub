'use client';

import * as React from 'react';
import type { EvaluationPatch, SolutionDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { useToast } from '@/components/common/toast-provider';
import { apiEnvelope } from '@/lib/api-client';
import { clearResourceCache, useResource } from '@/lib/use-resource';
import { useSolutionEdits, type PickField } from '@/lib/use-solution-edits';
import { type CountSnapshot, useOptimisticCount } from './optimistic-count';

const PORTFOLIO_KEY = 'aih.portfolioPicks';

interface Picks {
  shortlist: ReadonlySet<string>;
  /** false khi chưa tải xong shortlist từ server. */
  ready: boolean;
  /** true khi tải shortlist thất bại; gọi `reload` để thử lại. */
  failed: boolean;
  reload: () => void;
  likedCount: number | undefined;
  readCount: number | undefined;
  readRevision: number;
  pickRevisions: Record<PickField, number>;
  /**
   * Tăng khi Danh sách rút gọn đổi mà không đi qua `refreshResources`: bật bằng nút và mọi lượt lưu qua form Chi tiết.
   * Bỏ bằng nút đã có `refreshResources` nên không tăng, tránh hai GET danh sách (CR-057).
   */
  shortlistListRevision: number;
  toggleShortlist: (solution: SolutionDTO) => void;
  toggleLike: (solution: SolutionDTO) => void;
  toggleRead: (solution: SolutionDTO) => void;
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

/** Số đếm kèm `order` lúc bắt đầu tải, để overlay biết lần lưu nào đã nằm trong số server (cùng mẫu withEdits). */
function usePickCount(filter: 'liked' | 'read', order: { readonly current: number }) {
  return useResource(`${filter}-count`, async (): Promise<CountSnapshot | undefined> => {
    const fetchedBefore = order.current;
    const result = await apiEnvelope<{ data: SolutionDTO[]; pagination?: { total: number } }>(
      `/api/solutions?${filter}=true&pageSize=1`,
    );
    const total = result.pagination?.total;
    return total === undefined ? undefined : { total, fetchedBefore };
  });
}

const SAVE_ERRORS: Record<PickField, string> = {
  isLiked: 'Không lưu được trạng thái Thích. Thử lại sau.',
  isRead: 'Không lưu được trạng thái Đã đọc. Thử lại sau.',
  isShortlisted: 'Không lưu được danh sách rút gọn. Thử lại sau.',
};

export function PicksProvider({ children }: { children: React.ReactNode }) {
  // Cache SWR sống trên module nhưng `order` của provider mới bắt đầu từ 0: bỏ cache cũ trước khi con đọc (CR-051).
  React.useState(() => clearResourceCache());
  const edits = useSolutionEdits();
  const { server, shortlist } = useShortlist(edits);
  const liked = usePickCount('liked', edits.order);
  const read = usePickCount('read', edits.order);
  const likeCount = useOptimisticCount(liked.status === 'ready' ? liked.data : undefined);
  const readCount = useOptimisticCount(read.status === 'ready' ? read.data : undefined);
  const [pickRevisions, setPickRevisions] = React.useState({ isLiked: 0, isRead: 0, isShortlisted: 0 });
  const [shortlistListRevision, setShortlistListRevision] = React.useState(0);
  const portfolioPicks = usePortfolioPicks();
  const toast = useToast();

  async function saveEvaluation(id: string, patch: EvaluationPatch) {
    const solution = await edits.saveEvaluation(id, patch);
    // Revision Shortlist làm mới khoá cache số đếm Thư viện. toggle() gọi `edits.togglePick` nên không đi qua đây, không đếm đôi.
    if (patch.is_shortlisted !== undefined) {
      setPickRevisions((revisions) => ({ ...revisions, isShortlisted: revisions.isShortlisted + 1 }));
    }
    // Form Chi tiết không đi qua refreshResources, nên lượt lưu nào đổi Shortlist cũng phải báo Thư viện tải lại (CR-057).
    if (patch.is_shortlisted !== undefined) setShortlistListRevision((count) => count + 1);
    // Form đánh dấu Đã đọc (CR-061): tải lại số đếm thay vì cộng lạc quan, để số không nháy ngược.
    if (patch.is_read !== undefined) {
      setPickRevisions((revisions) => ({ ...revisions, isRead: revisions.isRead + 1 }));
      read.refresh();
    }
    return solution;
  }

  async function toggle(solution: SolutionDTO, field: PickField) {
    const delta = solution[field] ? -1 : 1;
    // CR-061: bật Shortlist cũng đánh dấu Đã đọc, nên bài chưa đọc làm số Đã đọc +1 ngay; bỏ Shortlist không đổi số này.
    const marksRead = field === 'isShortlisted' && delta > 0 && !solution.isRead;
    const readDelta = field === 'isRead' ? delta : marksRead ? 1 : 0;
    const likeDelta = field === 'isLiked' ? delta : 0;
    // Chỉ gọi khi có chênh lệch, để danh sách lưu của bộ đếm không ghi thêm mục 0.
    if (likeDelta) likeCount.start(likeDelta);
    if (readDelta) readCount.start(readDelta);
    const cancelCounts = () => {
      if (likeDelta) likeCount.cancel(likeDelta);
      if (readDelta) readCount.cancel(readDelta);
    };
    try {
      if (!(await edits.togglePick(solution, field))) {
        cancelCounts();
        return;
      }
      if (likeDelta) likeCount.settle(likeDelta, edits.order.current);
      if (readDelta) readCount.settle(readDelta, edits.order.current);
      if (field === 'isLiked') liked.refresh();
      if (readDelta !== 0) read.refresh();
      // Bỏ Shortlist đã có refreshResources (trong edits.togglePick), chỉ bật cần báo Thư viện ở đây.
      if (field === 'isShortlisted' && delta > 0) setShortlistListRevision((count) => count + 1);
      setPickRevisions((revisions) => {
        const bumped = { ...revisions, [field]: revisions[field] + 1 };
        if (marksRead) bumped.isRead = revisions.isRead + 1;
        return bumped;
      });
    } catch {
      cancelCounts();
      toast(SAVE_ERRORS[field]);
    }
  }

  const value: Picks = {
    ...portfolioPicks,
    order: edits.order,
    pendingPicks: edits.pendingPicks,
    withEdits: edits.withEdits,
    saveEvaluation,
    shortlist,
    ready: server.status === 'ready',
    failed: server.status === 'error',
    reload: server.reload,
    likedCount: likeCount.displayed,
    readCount: readCount.displayed,
    readRevision: pickRevisions.isRead,
    pickRevisions,
    shortlistListRevision,
    toggleShortlist: (solution) => void toggle(solution, 'isShortlisted'),
    toggleLike: (solution) => void toggle(solution, 'isLiked'),
    toggleRead: (solution) => void toggle(solution, 'isRead'),
  };

  return <PicksContext.Provider value={value}>{children}</PicksContext.Provider>;
}
