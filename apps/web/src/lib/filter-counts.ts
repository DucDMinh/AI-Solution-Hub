'use client';

import { apiEnvelope } from './api-client';
import { FILTER_VALUES, HOME_COUNT_STATUS, solutionsApiQueryString, type LibraryQuery, type LibraryTab, type ReadScope } from './library-query';
import { useResource } from './use-resource';

/** `status` không nằm ở đây: tab trang chủ là điều kiện nền, không phải một lựa chọn để đếm (CR-050). */
const COUNTED_KEYS = ['techType', 'feasibility', 'scaleTier'] as const;

/** Số bài theo từng giá trị của các filter enum; khoá không đếm (domain, tags) để trống. */
export type FilterCounts = Partial<Record<string, Record<string, number>>>;

type CountEnvelope = { data: unknown; pagination: { total: number } };

/** Chỉ cần tổng số nên lấy 1 bài mỗi truy vấn, không tải toàn bộ danh sách (CR-021). */
async function countTotal(key: string, value: string, readScope: ReadScope): Promise<number> {
  const read = readScope === undefined ? '' : `&read=${readScope}`;
  const status = readScope === 'false' ? `&status=${encodeURIComponent(HOME_COUNT_STATUS)}` : '';
  const result = await apiEnvelope<CountEnvelope>(
    `/api/solutions?${key}=${encodeURIComponent(value)}&page=1&pageSize=1${read}${status}`,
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
 * Số đếm theo phạm vi đã đọc của màn, gộp hai tab ở trang chủ. Độc lập với tìm kiếm và các nhóm lọc khác.
 */
export function useFilterCounts(readScope: ReadScope) {
  const resource = useResource(
    `filter-counts:${readScope ?? 'all'}`,
    () => loadCounts(readScope),
    { swr: true },
  );
  return { counts: resource.status === 'ready' ? resource.data : {}, refresh: resource.refresh };
}

/** Tổng theo tìm kiếm và bộ lọc trên cả hai tab, cùng khóa khi đổi tab hoặc trang. */
export function useHomeToolbarTotal(query: LibraryQuery, enabled: boolean) {
  const params = new URLSearchParams(solutionsApiQueryString({ ...query, page: 1, pageSize: 1 }));
  params.set('status', HOME_COUNT_STATUS);
  params.delete('sort');
  const url = `/api/solutions?${params}`;
  const resource = useResource(`home-toolbar-total:${enabled ? url : 'off'}`, async () => (
    enabled ? (await apiEnvelope<CountEnvelope>(url)).pagination.total : undefined
  ));
  return { total: resource.status === 'ready' ? resource.data : undefined, refresh: resource.refresh };
}

/**
 * Số bài của tab KHÔNG mở, đếm theo đúng tìm kiếm, bộ lọc và khoảng ngày hiện tại (CR-050).
 * Dùng `pageSize=1` như các số đếm khác; `enabled: false` (ba màn gộp) thì không gọi API.
 * `status` phân biệt "chưa biết" (loading), "lỗi" (không kèm số) và "đã biết" (ready) để màn hình không
 * báo "đã đọc hết" khi chưa đếm xong hoặc đếm lỗi.
 */
export function useOtherTabTotal(query: LibraryQuery, tab: LibraryTab, enabled: boolean) {
  const url = `/api/solutions?${solutionsApiQueryString({ ...query, status: tab, page: 1, pageSize: 1 })}`;
  const resource = useResource(`other-tab-total:${enabled ? url : 'off'}`, async () => (
    enabled ? (await apiEnvelope<CountEnvelope>(url)).pagination.total : undefined
  ), { swr: true });
  return {
    status: resource.status,
    total: resource.status === 'ready' ? resource.data : undefined,
    refresh: resource.refresh,
  };
}
