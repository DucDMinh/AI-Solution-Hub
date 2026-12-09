'use client';

import { apiEnvelope } from './api-client';
import { FILTER_VALUES } from './library-query';
import { useResource } from './use-resource';

const COUNTED_KEYS = ['techType', 'status', 'feasibility', 'scaleTier'] as const;

/** Số bài theo từng giá trị của các filter enum; khoá không đếm (domain, tags) để trống. */
export type FilterCounts = Partial<Record<string, Record<string, number>>>;

type CountEnvelope = { data: unknown; pagination: { total: number } };

/** Chỉ cần tổng số nên lấy 1 bài mỗi truy vấn, không tải toàn bộ danh sách (CR-021). */
async function countTotal(key: string, value: string): Promise<number> {
  const result = await apiEnvelope<CountEnvelope>(
    `/api/solutions?${key}=${encodeURIComponent(value)}&page=1&pageSize=1`,
  );
  return result.pagination.total;
}

async function loadCounts(): Promise<FilterCounts> {
  const totals = await Promise.all(
    COUNTED_KEYS.flatMap((key) =>
      (FILTER_VALUES[key] ?? []).map(async (value) => ({ key, value, total: await countTotal(key, value) })),
    ),
  );
  const counts: FilterCounts = {};
  for (const { key, value, total } of totals) {
    counts[key] = { ...counts[key], [value]: total };
  }
  return counts;
}

/**
 * Tổng trên mọi solution chưa archive (API luôn loại `is_archived`), không theo tìm kiếm
 * hay bộ lọc đang chọn. Đang tải hoặc lỗi thì rỗng: UI ẩn số, bộ lọc vẫn dùng được.
 */
export function useFilterCounts(): FilterCounts {
  const counts = useResource('filter-counts', loadCounts);
  return counts.status === 'ready' ? counts.data : {};
}
