'use client';

import type { SolutionDTO } from '@aih/contracts';
import { fetchAllSolutions } from './fetch-all-solutions';
import { FILTER_VALUES } from './library-query';
import { useResource } from './use-resource';

const COUNTED_KEYS = ['techType', 'status', 'feasibility', 'scaleTier'] as const;

/** Số bài theo từng giá trị của các filter enum; khoá không đếm (domain, tags) để trống. */
export type FilterCounts = Partial<Record<string, Record<string, number>>>;

function countValues(solutions: SolutionDTO[]): FilterCounts {
  return Object.fromEntries(
    COUNTED_KEYS.map((key) => {
      const counts = (FILTER_VALUES[key] ?? []).map(
        (value) => [value, solutions.filter((solution) => solution[key] === value).length] as const,
      );
      return [key, Object.fromEntries(counts)];
    }),
  );
}

/**
 * Tổng trên mọi solution chưa archive (API luôn loại `is_archived`), không theo tìm kiếm
 * hay bộ lọc đang chọn. Đang tải hoặc lỗi thì rỗng: UI ẩn số, bộ lọc vẫn dùng được.
 */
export function useFilterCounts(): FilterCounts {
  const counts = useResource('filter-counts', async () => countValues(await fetchAllSolutions('')));
  return counts.status === 'ready' ? counts.data : {};
}
