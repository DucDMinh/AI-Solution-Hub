import { vi } from 'vitest';
import type { NewsClusterDTO, NewsDealDTO } from '@aih/contracts';

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

export function deal(position: number, group: NewsDealDTO['group'], extra: Partial<NewsDealDTO> = {}): NewsDealDTO {
  return {
    position,
    updatedOn: '2026-12-10',
    group,
    provider: `NCC ${position}`,
    name: `Deal ${position}`,
    originalPrice: '$10.00',
    dealPrice: '$5.00',
    saving: '50.0%',
    howTo: 'Nhập mã',
    conditions: 'Đến 31/12',
    linkLabel: 'Xem deal',
    linkUrl: 'https://example.com/deal',
    ...extra,
  };
}

export function cluster(code: string, updatedOn: string, deals: NewsDealDTO[], extra: Partial<NewsClusterDTO> = {}): NewsClusterDTO {
  return {
    code,
    updatedOn,
    title: `Tiêu đề ${code}`,
    imageSummary: 'Tóm tắt ảnh',
    chatSummary: 'Tóm tắt chat',
    digest: 'Dòng 1\nXem https://example.com/a.\nDòng 3',
    deals,
    ...extra,
  };
}

export const page = (data: NewsClusterDTO[], total: number, extra: Record<string, unknown> = {}) => ({
  data,
  pagination: { page: 1, pageSize: 5, total, totalPages: Math.max(1, Math.ceil(total / 5)) },
  lastSyncedAt: '2026-12-07T18:05:00.000Z',
  ...extra,
});

export const twoClusters = page(
  [
    cluster('Cum tin #2', '2026-12-12', [deal(1, 'image'), deal(2, 'chat'), deal(3, 'image')]),
    cluster('Cum tin #1', '2026-12-10', [deal(4, 'image')]),
  ],
  2,
);

export function stubFetch(response: unknown) {
  const fetchMock = vi.fn(async () => json(response));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export const requestedUrls = (fetchMock: { mock: { calls: unknown[][] } }) => fetchMock.mock.calls.map((call) => String(call[0]));
