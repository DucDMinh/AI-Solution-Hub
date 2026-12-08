'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { useToast } from '@/components/common/toast-provider';
import { apiEnvelope } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';

export const MAX_COMPARE = 3;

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

/**
 * Layer 0: shortlist khởi tạo từ DB, toggle chỉ giữ ở client (nối API ghi ở task 1.05/1.06).
 */
export function PicksProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const server = useResource('shortlist', async () => {
    const page = await apiEnvelope<{ data: SolutionDTO[] }>('/api/solutions?shortlisted=true&pageSize=100');
    return page.data.map((solution) => solution.id);
  });
  const [local, setLocal] = React.useState<ReadonlySet<string> | null>(null);
  const [compare, setCompare] = React.useState<ReadonlySet<string>>(new Set());
  const serverIds = server.status === 'ready' ? server.data : undefined;
  const shortlist = React.useMemo(() => local ?? new Set(serverIds), [local, serverIds]);

  const value: Picks = {
    shortlist,
    compare,
    ready: server.status === 'ready',
    failed: server.status === 'error',
    reload: server.reload,
    toggleShortlist: (id) => setLocal(toggled(shortlist, id)),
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
