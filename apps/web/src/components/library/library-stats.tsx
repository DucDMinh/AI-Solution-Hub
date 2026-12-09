'use client';

import * as React from 'react';
import { StatCard } from '@/components/common/stat-card';
import { usePicks } from '@/components/layout/picks-provider';
import { api, apiEnvelope } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';

async function total(filter: string): Promise<number> {
  const page = await apiEnvelope<{ data: unknown; pagination: { total: number } }>(`/api/solutions?pageSize=1${filter}`);
  return page.pagination.total;
}

async function loadStats() {
  const [all, feasible, groups] = await Promise.all([
    total(''),
    total('&feasibility=feasible'),
    api.get<{ tags: unknown[] }[]>('/api/tags'),
  ]);
  return { all, feasible, tags: groups.reduce((sum, group) => sum + group.tags.length, 0) };
}

/** Lỗi stat không chặn danh sách: chỉ ẩn hàng số liệu. */
export function LibraryStats() {
  const stats = useResource('library-stats', loadStats);
  const picks = usePicks();
  if (stats.status === 'error') return null;
  const data = stats.status === 'ready' ? stats.data : undefined;
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <StatCard label="Tổng giải pháp" value={data?.all} />
      <StatCard label="Khả thi" value={data?.feasible} />
      <StatCard label="Danh sách rút gọn" value={picks.failed ? '—' : picks.ready ? picks.shortlist.size : undefined} />
      <StatCard label="Thẻ" value={data?.tags} />
    </div>
  );
}
