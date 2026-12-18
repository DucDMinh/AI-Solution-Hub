'use client';

import { apiEnvelope } from './api-client';
import { FILTER_VALUES, HOME_COUNT_STATUS, libraryFacetParams, solutionsApiQueryString, type LibraryQuery, type LibrarySection, type LibraryTab } from './library-query';
import { useResource } from './use-resource';

/** `status` không nằm ở đây: tab trang chủ là điều kiện nền, không phải một lựa chọn để đếm (CR-050). */
const COUNTED_KEYS = ['techType', 'feasibility', 'scaleTier'] as const;

/** Số bài theo từng giá trị của các filter enum; khoá không đếm (domain, tags) để trống. */
export type FilterCounts = Partial<Record<string, Record<string, number>>>;

type CountEnvelope = { data: unknown; pagination: { total: number } };

/** Chỉ cần tổng số nên lấy 1 bài mỗi truy vấn, không tải toàn bộ danh sách (CR-021). */
async function countTotal(key: string, value: string, scope: string): Promise<number> {
  const result = await apiEnvelope<CountEnvelope>(
    `/api/solutions?${key}=${encodeURIComponent(value)}&page=1&pageSize=1&${scope}`,
  );
  return result.pagination.total;
}

async function loadCounts(scope: string): Promise<FilterCounts> {
  const totals = await Promise.all(
    COUNTED_KEYS.flatMap((key) =>
      (FILTER_VALUES[key] ?? []).map(async (value) => ({ key, value, total: await countTotal(key, value, scope) })),
    ),
  );
  const counts: FilterCounts = {};
  for (const { key, value, total } of totals) {
    counts[key] = { ...counts[key], [value]: total };
  }
  return counts;
}

/**
 * Số đếm theo phạm vi của mục, gộp hai tab ở trang chủ. Độc lập với tìm kiếm và các nhóm lọc khác.
 */
export function useFilterCounts(section: LibrarySection, membershipRevision: number, shortlistRevision: number): FilterCounts {
  const scope = libraryFacetParams(section);
  const resource = useResource(
    `filter-counts:${section}:${membershipRevision}:${shortlistRevision}`,
    () => loadCounts(scope),
    { swr: true },
  );
  return resource.status === 'ready' ? resource.data : {};
}

/** Trong mục Đã thích/Đã đọc, Shortlist là điều kiện lọc trên tập của mục đang mở. */
export function useScopedShortlistCount(section: LibrarySection, membershipRevision: number, shortlistRevision: number) {
  const scoped = section === 'liked' || section === 'read';
  const resource = useResource(
    scoped ? `shortlist-facet:${section}:${membershipRevision}:${shortlistRevision}` : 'shortlist-facet:off',
    async () => scoped ? countTotal('shortlisted', 'true', libraryFacetParams(section)) : undefined,
    { swr: scoped },
  );
  return resource.status === 'ready' ? resource.data : undefined;
}

/**
 * Tổng bài mọi bài cho số liệu Home (R-54): một request `pageSize=1`, không đổi theo bộ lọc,
 * không tải cả danh sách (CR-021). Đang tải/lỗi trả `undefined` để màn hiện "—".
 */
export function useSolutionsTotal(): number | undefined {
  const resource = useResource('solutions-total', async () => (
    (await apiEnvelope<CountEnvelope>('/api/solutions?pageSize=1')).pagination.total
  ), { swr: true });
  return resource.status === 'ready' ? resource.data : undefined;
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
  const resource = useResource(`other-tab-total:${enabled ? url : 'off'}`, async () => {
    if (!enabled) return undefined;
    return (await apiEnvelope<CountEnvelope>(url)).pagination.total;
  }, { swr: true });
  return {
    status: resource.status,
    total: resource.status === 'ready' ? resource.data : undefined,
    refresh: resource.refresh,
    // CR-066: tự chuyển tab chỉ dựa vào số đếm đã tải lại thành công, không dùng cache cũ hay lượt tải nền lỗi.
    stale: resource.stale,
    refreshFailed: resource.refreshFailed,
  };
}
