'use client';

import { apiEnvelope } from './api-client';
import { FILTER_VALUES, type ReadScope } from './library-query';
import { useResource } from './use-resource';

const COUNTED_KEYS = ['techType', 'status', 'feasibility', 'scaleTier'] as const;

/** Số bài theo từng giá trị của các filter enum; khoá không đếm (domain, tags) để trống. */
export type FilterCounts = Partial<Record<string, Record<string, number>>>;

type CountEnvelope = { data: unknown; pagination: { total: number } };

/** Chỉ cần tổng số nên lấy 1 bài mỗi truy vấn, không tải toàn bộ danh sách (CR-021). */
async function countTotal(key: string, value: string, readScope: ReadScope): Promise<number> {
  const read = readScope === undefined ? '' : `&read=${readScope}`;
  const result = await apiEnvelope<CountEnvelope>(
    `/api/solutions?${key}=${encodeURIComponent(value)}&page=1&pageSize=1${read}`,
  );
  return result.pagination.total;
}

async function loadCounts(readScope: ReadScope): Promise<FilterCounts> {
  const totals = await Promise.all(
    COUNTED_KEYS.flatMap((key) =>
      (FILTER_VALUES[key] ?? []).map(async (value) => ({ key, value, total: await countTotal(key, value, readScope) })),
    ),
  );
  const counts: FilterCounts = {};
  for (const { key, value, total } of totals) {
    counts[key] = { ...counts[key], [value]: total };
  }
  return counts;
}

/**
 * Số đếm theo phạm vi đã đọc của màn, độc lập với tìm kiếm và các nhóm lọc khác.
 */
export function useFilterCounts(readScope: ReadScope) {
  const resource = useResource(`filter-counts:${readScope ?? 'all'}`, () => loadCounts(readScope));
  return { counts: resource.status === 'ready' ? resource.data : {}, refresh: resource.refresh };
}
