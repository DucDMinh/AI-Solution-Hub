import * as React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NewsDealDetailDTO } from '@aih/contracts';
import { cluster, deal, json, page, requestedUrls, stubFetch } from './news-clusters-fixtures';
import { NewsDeals as NewsDealsPanel } from './news-deals';
import { NewsScreen } from './news-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const currentDeal = { ...deal(1, 'image'), clusterCode: 'Cụm mới' };
const olderDeal = { ...deal(2, 'chat'), clusterCode: 'Cụm cũ #2' };

function NewsDeals({ initialCode, initialPosition = null }: { initialCode: string; initialPosition?: number | null }) {
  const [position, setPosition] = React.useState(initialPosition);
  return <NewsDealsPanel initialCode={initialCode} position={position} onClearPosition={() => setPosition(null)} />;
}

function dealPage(data: NewsDealDetailDTO[], total = data.length, currentPage = 1) {
  return {
    data,
    pagination: { page: currentPage, pageSize: 20, total, totalPages: Math.ceil(total / 20) },
    lastSyncedAt: '2026-12-10T02:00:00.000Z',
  };
}

describe('tab Deal Giảm Giá Chi Tiết', () => {
  it('từ panel cụm mở tab Deal đúng mã + position, chuyển focus và giữ trang cụm khi quay lại', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input), 'https://example.com');
      if (url.pathname === '/api/news/deals') {
        const position = url.searchParams.get('position');
        const matched = position !== null ? [{ ...olderDeal, position: Number(position) }] : [olderDeal];
        return json(dealPage(matched));
      }
      const requestedPage = Number(url.searchParams.get('page'));
      const code = requestedPage === 2 ? olderDeal.clusterCode : currentDeal.clusterCode;
      const deals = requestedPage === 2 ? [deal(2, 'chat')] : [];
      return json(page([cluster(code, '2026-12-10', deals)], 6, {
        pagination: { page: requestedPage, pageSize: 5, total: 6, totalPages: 2 },
      }));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsScreen />);
    await screen.findByRole('region', { name: `Cụm tin ${currentDeal.clusterCode}` });
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    await screen.findByRole('region', { name: `Cụm tin ${olderDeal.clusterCode}` });
    const panelEl = screen.getByRole('region', { name: `Cụm tin ${olderDeal.clusterCode}` });
    fireEvent.click(within(panelEl).getByRole('button', { name: 'Xem deal' }));

    const dealsTab = screen.getByRole('tab', { name: 'Deal Giảm Giá Chi Tiết' });
    expect(document.activeElement).toBe(dealsTab);
    expect(dealsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByDisplayValue(olderDeal.clusterCode)).toBeTruthy();
    const dealsPanel = screen.getByRole('tabpanel', { name: 'Deal Giảm Giá Chi Tiết' });
    expect(await within(dealsPanel).findByText('Deal 2')).toBeTruthy();
    const dealUrl = new URL(requestedUrls(fetchMock).at(-1)!, 'https://example.com');
    expect(dealUrl.searchParams.get('clusterCode')).toBe('Cụm cũ #2');
    expect(dealUrl.searchParams.get('position')).toBe('2');
    expect(dealUrl.searchParams.get('page')).toBe('1');

    fireEvent.click(screen.getByRole('tab', { name: 'Cụm tin' }));
    const clustersPanel = screen.getByRole('region', { name: `Cụm tin ${olderDeal.clusterCode}` });
    expect(within(clustersPanel).getByText(`Tiêu đề ${olderDeal.clusterCode}`)).toBeTruthy();
  });

  it('chọn nhóm bỏ mã, gõ mã bỏ nhóm, bộ lọc mới quay về trang đầu và có thể xóa lọc', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { searchParams } = new URL(String(input), 'https://example.com');
      const currentPage = Number(searchParams.get('page'));
      if (searchParams.get('clusterCode') === 'Không tồn tại') return json(dealPage([]));
      if (searchParams.get('group') === 'chat') return json(dealPage([olderDeal]));
      return json(dealPage([currentDeal], 22, currentPage));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} />);
    await screen.findByText('Deal 1');
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await screen.findByText('Trang 2 / 2');
    const code = screen.getByRole<HTMLInputElement>('textbox', { name: 'Mã cụm tin' });
    const group = screen.getByRole('combobox', { name: 'Nhóm' });
    fireEvent.click(group);
    expect(within(screen.getByRole('listbox', { name: 'Nhóm' })).getAllByRole('option').map(({ textContent }) => textContent))
      .toEqual(['Tất cả nhóm', 'Ảnh (API)', 'Chat & Sub']);
    fireEvent.click(screen.getByRole('option', { name: 'Chat & Sub' }));
    expect(await screen.findByText('Deal 2')).toBeTruthy();
    expect(code.value).toBe('');
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/deals?page=1&group=chat');

    fireEvent.change(code, { target: { value: 'Không tồn tại' } });
    expect(group.textContent).toBe('Tất cả nhóm');
    expect(screen.queryByText('Deal 2')).toBeNull();
    expect(await screen.findByText('Không có deal khớp với bộ lọc.')).toBeTruthy();
    const lastQuery = new URL(requestedUrls(fetchMock).at(-1)!, 'https://example.com').searchParams;
    expect(lastQuery.get('clusterCode')).toBe('Không tồn tại');
    expect(lastQuery.has('group')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(await screen.findByText('Deal 1')).toBeTruthy();
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/deals?page=1');
  });

  it('trạng thái lỗi có nút thử lại', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async () =>
      fail ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json(dealPage([currentDeal])),
    ));
    render(<NewsDeals initialCode="" />);
    expect(await screen.findByText('Không tải được danh sách deal.')).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Deal 1')).toBeTruthy();
  });

  it('hiển thị giá nguyên văn, dữ liệu trống và cả trường hợp có hoặc không có link an toàn', async () => {
    const long = 'x'.repeat(70);
    stubFetch(dealPage([
      currentDeal,
      { ...olderDeal, originalPrice: 'N/A', howTo: '', provider: long, linkUrl: 'javascript:alert(1)', linkLabel: 'unsafe' + long },
      { ...olderDeal, position: 3, linkUrl: null, linkLabel: 'no-url' + long },
    ]));
    render(<NewsDeals initialCode="" />);
    await screen.findByText('Deal 1');
    const link = screen.getByRole('link', { name: /Xem deal/ });
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.className).toContain('max-lg:min-h-11');
    expect(link.className).toContain('max-lg:min-w-11');
    expect(screen.getByText('N/A')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
    for (const text of [long, 'unsafe' + long, 'no-url' + long]) {
      expect(screen.getByText(text).closest('[class*="break-words"]')).toBeTruthy();
    }
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});

describe('tab Deal Giảm Giá Chi Tiết: xem đơn lẻ theo position (CR-047)', () => {
  it('initialPosition gửi kèm query, hiện trạng thái xem đơn lẻ và nút Xem tất cả deal', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { searchParams } = new URL(String(input), 'https://example.com');
      if (searchParams.has('position')) return json(dealPage([currentDeal]));
      return json(dealPage([currentDeal, olderDeal]));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} initialPosition={1} />);
    expect(await screen.findByText('Deal 1')).toBeTruthy();
    expect(screen.queryByText('Deal 2')).toBeNull();
    const params = new URL(requestedUrls(fetchMock).at(-1)!, 'https://example.com').searchParams;
    expect(params.get('position')).toBe('1');
    expect(params.get('clusterCode')).toBe('Cụm mới');
    expect(screen.getByText('Đang xem 1 deal đã chọn · Mã cụm Cụm mới.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả deal' }));
    expect(await screen.findByText('Deal 2')).toBeTruthy();
    const allParams = new URL(requestedUrls(fetchMock).at(-1)!, 'https://example.com').searchParams;
    expect(allParams.has('position')).toBe(false);
    expect(allParams.has('clusterCode')).toBe(false);
    expect(allParams.has('group')).toBe(false);
    expect(screen.queryByText(/Đang xem 1 deal đã chọn/)).toBeNull();
  });

  it('chọn nhóm là bộ lọc tay: bỏ position trước khi áp nhóm', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { searchParams } = new URL(String(input), 'https://example.com');
      if (searchParams.has('position')) return json(dealPage([currentDeal]));
      if (searchParams.get('group') === 'chat') return json(dealPage([olderDeal]));
      return json(dealPage([]));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} initialPosition={1} />);
    expect(await screen.findByText('Deal 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('combobox', { name: 'Nhóm' }));
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Nhóm' })).getByRole('option', { name: 'Chat & Sub' }));
    expect(await screen.findByText('Deal 2')).toBeTruthy();
    const params = new URL(requestedUrls(fetchMock).at(-1)!, 'https://example.com').searchParams;
    expect(params.get('group')).toBe('chat');
    expect(params.has('position')).toBe(false);
    expect(screen.queryByText(/Đang xem 1 deal đã chọn/)).toBeNull();
  });

  it('gõ mã cụm là bộ lọc tay: bỏ position trước khi áp mã mới', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { searchParams } = new URL(String(input), 'https://example.com');
      if (searchParams.has('position')) return json(dealPage([currentDeal]));
      return json(dealPage([]));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} initialPosition={1} />);
    expect(await screen.findByText('Deal 1')).toBeTruthy();

    const code = screen.getByRole<HTMLInputElement>('textbox', { name: 'Mã cụm tin' });
    fireEvent.change(code, { target: { value: 'Không tồn tại' } });
    expect(await screen.findByText('Không có deal khớp với bộ lọc.')).toBeTruthy();
    const params = new URL(requestedUrls(fetchMock).at(-1)!, 'https://example.com').searchParams;
    expect(params.get('clusterCode')).toBe('Không tồn tại');
    expect(params.has('position')).toBe(false);
    expect(screen.queryByText(/Đang xem 1 deal đã chọn/)).toBeNull();
  });

  it('position không còn: trạng thái rỗng theo bộ lọc kèm đường Xem tất cả deal', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { searchParams } = new URL(String(input), 'https://example.com');
      if (searchParams.has('position')) return json(dealPage([]));
      return json(dealPage([currentDeal, olderDeal]));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} initialPosition={999} />);
    expect(await screen.findByText('Deal đã chọn không còn trong dữ liệu đồng bộ.')).toBeTruthy();
    expect(screen.getByText('Đang xem 1 deal đã chọn · Mã cụm Cụm mới.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả deal' }));
    expect(await screen.findByText('Deal 2')).toBeTruthy();
    const params = new URL(requestedUrls(fetchMock).at(-1)!, 'https://example.com').searchParams;
    expect(params.has('position')).toBe(false);
    expect(params.has('clusterCode')).toBe(false);
  });
});
