import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SolutionDTO } from '@aih/contracts';
import { fetchAllSolutions } from './fetch-all-solutions';
import { mockSolutions } from './solutions-fixture';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

/** Sinh `count` solution hợp lệ từ fixture (id unique) để test nhiều trang. */
function pageOf(count: number, offset: number): SolutionDTO[] {
  return Array.from({ length: count }, (_, index) => ({
    ...mockSolutions[(offset + index) % mockSolutions.length],
    id: `s-${offset + index}`,
  }));
}

const pageFromPath = (path: string) => Number(/[?&]page=(\d+)/.exec(path)?.[1] ?? 1);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchAllSolutions', () => {
  it('lấy đủ mọi trang khi totalPages báo đúng', async () => {
    const pages = [pageOf(100, 0), pageOf(20, 100)];
    const fetchMock = vi.fn(async (path: string) => json({ data: pages[pageFromPath(path) - 1] ?? [], pagination: { totalPages: 2 } }));
    vi.stubGlobal('fetch', fetchMock);

    const all = await fetchAllSolutions();

    expect(all).toHaveLength(120);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('vẫn lấy đủ khi totalPages báo thiếu (báo 2, thực tế 3 trang)', async () => {
    const pages = [pageOf(100, 0), pageOf(100, 100), pageOf(50, 200)];
    const fetchMock = vi.fn(async (path: string) => json({ data: pages[pageFromPath(path) - 1] ?? [], pagination: { totalPages: 2 } }));
    vi.stubGlobal('fetch', fetchMock);

    const all = await fetchAllSolutions();

    expect(all).toHaveLength(250);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('trang rỗng giữa chừng → dừng an toàn, không lặp vô hạn', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      const page = pageFromPath(path);
      return json({ data: page === 1 ? pageOf(100, 0) : [], pagination: { totalPages: 5 } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const all = await fetchAllSolutions();

    expect(all).toHaveLength(100);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('totalPages báo thừa → dừng ở trang rỗng, trả về đúng dữ liệu có', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      const page = pageFromPath(path);
      return json({ data: page === 1 ? pageOf(5, 0) : [], pagination: { totalPages: 5 } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const all = await fetchAllSolutions();

    expect(all).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
