'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { useToast } from '@/components/common/toast-provider';
import { api, apiEnvelope } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';

export const MAX_COMPARE = 3;
const PORTFOLIO_KEY = 'aih.portfolioPicks';

interface Picks {
  shortlist: ReadonlySet<string>;
  compare: ReadonlySet<string>;
  /** false khi chưa tải xong shortlist từ server. */
  ready: boolean;
  /** true khi tải shortlist thất bại; gọi `reload` để thử lại. */
  failed: boolean;
  reload: () => void;
  toggleShortlist: (id: string) => void;
  toggleCompare: (id: string) => void;
  /** Id theo thứ tự chọn. */
  portfolio: readonly string[];
  /** false khi chưa đọc xong localStorage; chỉ đổi lựa chọn sau khi true, nếu không lần đọc sẽ đè mất. */
  portfolioReady: boolean;
  togglePortfolio: (id: string) => void;
  setPortfolio: (ids: readonly string[]) => void;
}

const PicksContext = React.createContext<Picks | null>(null);

export function usePicks(): Picks {
  const picks = React.useContext(PicksContext);
  if (!picks) throw new Error('usePicks phải dùng bên trong PicksProvider.');
  return picks;
}

function toggled(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

export function ShortlistErrorNotice() {
  const { failed, reload } = usePicks();
  if (!failed) return null;
  return (
    <div className="mb-4">
      <ErrorCallout message="Không tải được shortlist." onRetry={reload} />
    </div>
  );
}

/** Shortlist: tải từ DB, bật/tắt lạc quan rồi PATCH; lỗi thì hoàn lại đúng mục đó. */
function useShortlist() {
  const toast = useToast();
  const server = useResource('shortlist', async () => {
    const page = await apiEnvelope<{ data: SolutionDTO[] }>('/api/solutions?shortlisted=true&pageSize=100');
    return page.data.map((solution) => solution.id);
  });
  const [changes, setChanges] = React.useState<ReadonlyMap<string, boolean>>(new Map());
  const pending = React.useRef(new Set<string>());
  const serverIds = server.status === 'ready' ? server.data : undefined;
  const shortlist = React.useMemo(() => {
    const ids = new Set(serverIds);
    for (const [id, picked] of changes) {
      if (picked) ids.add(id);
      else ids.delete(id);
    }
    return ids;
  }, [changes, serverIds]);

  const setPicked = (id: string, picked: boolean) => setChanges((current) => new Map(current).set(id, picked));

  async function toggleShortlist(id: string) {
    // Một request mỗi mục tại một thời điểm, tránh hai PATCH về sai thứ tự.
    if (pending.current.has(id)) return;
    pending.current.add(id);
    const picked = !shortlist.has(id);
    setPicked(id, picked);
    try {
      await api.patch(`/api/solutions/${encodeURIComponent(id)}/evaluation`, { is_shortlisted: picked });
    } catch {
      setPicked(id, !picked);
      toast('Không lưu được shortlist. Thử lại sau.');
    } finally {
      pending.current.delete(id);
    }
  }

  return { server, shortlist, toggleShortlist };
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

  const togglePortfolio = React.useCallback((id: string) => {
    setIds((current) => (current.includes(id) ? current.filter((picked) => picked !== id) : [...current, id]));
  }, []);
  const setPortfolio = React.useCallback((ids: readonly string[]) => setIds([...new Set(ids)]), []);

  return { portfolio, portfolioReady, togglePortfolio, setPortfolio };
}

export function PicksProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const { server, shortlist, toggleShortlist } = useShortlist();
  const portfolioPicks = usePortfolioPicks();
  const [compare, setCompare] = React.useState<ReadonlySet<string>>(new Set());

  const value: Picks = {
    ...portfolioPicks,
    shortlist,
    compare,
    ready: server.status === 'ready',
    failed: server.status === 'error',
    reload: server.reload,
    toggleShortlist: (id) => void toggleShortlist(id),
    toggleCompare: (id) => {
      if (!compare.has(id) && compare.size >= MAX_COMPARE) {
        toast(`Chỉ so sánh tối đa ${MAX_COMPARE} giải pháp.`);
        return;
      }
      setCompare(toggled(compare, id));
    },
  };

  return <PicksContext.Provider value={value}>{children}</PicksContext.Provider>;
}
