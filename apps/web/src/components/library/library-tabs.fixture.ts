import { vi } from 'vitest';
import { mockSolutions } from '@/lib/solutions-fixture';

export const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

export const failed = () => new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'x' } }), { status: 500 });

export const requestPaths = (fetchMock: { mock: { calls: unknown[][] } }) => fetchMock.mock.calls.map(([path]) => String(path));

export interface TabStubOptions {
  /** Số bài Đã đọc (`read=true`), để màn hình biết "đã đọc hết" hay "chưa có dữ liệu". */
  readTotal?: number;
  /** Ghi đè request đếm `pageSize=1` của một tab; trả `undefined` để dùng số mặc định. */
  countOverride?: (tab: 'new' | 'archive') => Promise<Response> | undefined;
  combinedCountOverride?: () => Promise<Response>;
  /** Chạy khi có PATCH (bật/tắt Đã đọc), để test đổi số đếm như máy chủ thật. */
  onPatch?: () => void;
}

/** Giả lập API cho trang chủ: tổng của từng tab lấy từ `totals` ở thời điểm gọi. */
export function stubTabs(totals: { new: number; archive: number }, options: TabStubOptions = {}) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      options.onPatch?.();
      return json({ data: { ...mockSolutions[0], isRead: true } });
    }
    if (path.startsWith('/api/tags')) return json({ data: [] });
    if (path.includes('shortlisted=true')) return json({ data: [] });
    if (path === '/api/solutions?read=true&pageSize=1') return json({ data: [], pagination: { total: options.readTotal ?? 0 } });
    const params = new URL(path, 'http://localhost').searchParams;
    const status = params.get('status');
    if (params.get('pageSize') === '1' && status === 'new,archive') {
      return options.combinedCountOverride?.() ?? json({ data: [], pagination: { total: totals.new + totals.archive } });
    }
    const tab = status === 'archive' ? 'archive' : 'new';
    const total = totals[tab];
    if (/pageSize=1(&|$)/.test(path)) return options.countOverride?.(tab) ?? json({ data: [], pagination: { total } });
    return json({ data: total ? [mockSolutions[0]] : [], pagination: { total, totalPages: Math.ceil(total / 10) } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
