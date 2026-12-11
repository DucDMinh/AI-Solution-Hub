import * as React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NewsDealDetailDTO } from '@aih/contracts';
import { cluster, deal, json, page, requestedUrls } from './news-clusters-fixtures';
import { NewsDeals as NewsDealsPanel } from './news-deals';
import { NewsScreen } from './news-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const currentDeal = { ...deal(1, 'image'), clusterCode: 'Cụm mới' };
const olderDeal = { ...deal(2, 'chat'), clusterCode: 'Cụm cũ #2' };
const clusterOptions = [
  { code: currentDeal.clusterCode, title: 'Tiêu đề mới', updatedOn: '2026-12-10' },
  { code: olderDeal.clusterCode, title: 'Tiêu đề cũ', updatedOn: '2026-12-09' },
];

function optionsPage(currentPage = 1, totalPages = 1) {
  const data = totalPages === 1 ? clusterOptions : clusterOptions.slice(currentPage - 1, currentPage);
  return json({ data, pagination: { page: currentPage, pageSize: 100, total: clusterOptions.length, totalPages } });
}

function lastDealUrl(fetchMock: ReturnType<typeof vi.fn>) {
  return requestedUrls(fetchMock).filter((url) => url.startsWith('/api/news/deals?')).at(-1)!;
}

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
      if (url.pathname === '/api/news/cluster-options') return optionsPage();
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
    expect(screen.getByRole('combobox', { name: 'Cụm tin' }).textContent).toContain(olderDeal.clusterCode);
    const dealsPanel = screen.getByRole('tabpanel', { name: 'Deal Giảm Giá Chi Tiết' });
    expect(await within(dealsPanel).findByText('Deal 2')).toBeTruthy();
    const dealUrl = new URL(lastDealUrl(fetchMock), 'https://example.com');
    expect(dealUrl.searchParams.get('clusterCode')).toBe('Cụm cũ #2');
    expect(dealUrl.searchParams.get('position')).toBe('2');
    expect(dealUrl.searchParams.get('page')).toBe('1');

    fireEvent.click(screen.getByRole('tab', { name: 'Cụm tin' }));
    const clustersPanel = screen.getByRole('region', { name: `Cụm tin ${olderDeal.clusterCode}` });
    expect(within(clustersPanel).getByText(`Tiêu đề ${olderDeal.clusterCode}`)).toBeTruthy();
  });

  it('tìm cùng cụm và nhóm, chọn được cụm ở trang metadata sau và xóa tất cả điều kiện', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { pathname, searchParams } = new URL(String(input), 'https://example.com');
      const currentPage = Number(searchParams.get('page'));
      if (pathname === '/api/news/cluster-options') return optionsPage(currentPage, 2);
      if (searchParams.get('q') === '%_') return json(dealPage([]));
      if (searchParams.get('group') === 'chat') {
        return json(dealPage(searchParams.get('clusterCode') === olderDeal.clusterCode ? [olderDeal] : []));
      }
      return json(dealPage([currentDeal], 22, currentPage));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} />);
    await screen.findByText('Deal 1');
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await screen.findByText('Trang 2 / 2');
    const code = screen.getByRole('combobox', { name: 'Cụm tin' });
    const group = screen.getByRole('combobox', { name: 'Nhóm' });
    fireEvent.click(group);
    expect(within(screen.getByRole('listbox', { name: 'Nhóm' })).getAllByRole('option').map(({ textContent }) => textContent))
      .toEqual(['Tất cả nhóm', 'Ảnh (API)', 'Chat & Gói thuê bao']);
    fireEvent.click(screen.getByRole('option', { name: 'Chat & Gói thuê bao' }));
    expect(await screen.findByText('Không có deal khớp với bộ lọc.')).toBeTruthy();
    expect(code.textContent).toContain(currentDeal.clusterCode);
    fireEvent.click(code);
    fireEvent.click(await screen.findByRole('option', { name: /Cụm cũ #2/ }));
    expect(await screen.findByText('Deal 2')).toBeTruthy();
    expect(group.textContent).toBe('Chat & Gói thuê bao');
    expect(requestedUrls(fetchMock)).toContain('/api/news/cluster-options?page=2&pageSize=100');
    const search = screen.getByRole('searchbox', { name: 'Tìm kiếm deal' });
    fireEvent.change(search, { target: { value: '  %_  ' } });
    await waitFor(() => expect(new URL(lastDealUrl(fetchMock), 'https://example.com').searchParams.get('q')).toBe('%_'));
    expect(await screen.findByText('Không có deal khớp với bộ lọc.')).toBeTruthy();
    expect(Object.fromEntries(new URL(lastDealUrl(fetchMock), 'https://example.com').searchParams))
      .toEqual({ page: '1', clusterCode: olderDeal.clusterCode, group: 'chat', q: '%_' });

    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(await screen.findByText('Deal 1')).toBeTruthy();
    expect(lastDealUrl(fetchMock)).toBe('/api/news/deals?page=1');
    expect(document.activeElement).toBe(search);
  });

  it('lỗi metadata vẫn tìm được deal, giữ mã đang chọn và thử lại riêng bộ chọn cụm', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      if (String(input).startsWith('/api/news/cluster-options')) return fail ? json({}, 500) : optionsPage();
      return json(dealPage([currentDeal]));
    }));
    render(<NewsDeals initialCode={currentDeal.clusterCode} />);
    expect(await screen.findByText('Deal 1')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Cụm tin' }).textContent).toBe(currentDeal.clusterCode);
    fail = false;
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại cụm tin' }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Cụm tin' }).textContent).toContain('Tiêu đề mới'));
  });

  it('giữ mục đang trỏ khi kết quả metadata chèn lựa chọn phía trên', async () => {
    let finishOptions!: (response: Response) => void;
    const pendingOptions = new Promise<Response>((resolve) => { finishOptions = resolve; });
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      String(input).startsWith('/api/news/cluster-options') ? pendingOptions : json(dealPage([olderDeal])));
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={olderDeal.clusterCode} initialPosition={olderDeal.position} />);
    const trigger = screen.getByRole('combobox', { name: 'Cụm tin' });
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: olderDeal.clusterCode }).id);

    finishOptions(optionsPage());
    await screen.findByRole('option', { name: /Cụm mới/ });
    const olderOption = screen.getByRole('option', { name: /Cụm cũ #2/ });
    expect(trigger.getAttribute('aria-activedescendant')).toBe(olderOption.id);
    fireEvent.keyDown(trigger, { key: 'Enter' });
    const filters = new URL(lastDealUrl(fetchMock), 'https://example.com').searchParams;
    expect(filters.get('clusterCode')).toBe(olderDeal.clusterCode);
    expect(filters.get('position')).toBe(String(olderDeal.position));
    expect(screen.getByText(/Đang xem 1 deal đã chọn/)).toBeTruthy();
    expect(trigger.textContent).toContain(olderDeal.clusterCode);
  });

  it('trạng thái lỗi có nút thử lại', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      if (String(input).startsWith('/api/news/cluster-options')) return optionsPage();
      return fail ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json(dealPage([currentDeal]));
    }));
    render(<NewsDeals initialCode="" />);
    expect(await screen.findByText('Không tải được danh sách deal.')).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Deal 1')).toBeTruthy();
  });

  it('hiển thị giá nguyên văn, dữ liệu trống và cả trường hợp có hoặc không có link an toàn', async () => {
    const long = 'x'.repeat(70);
    const results = dealPage([
      currentDeal,
      { ...olderDeal, originalPrice: 'N/A', howTo: '', provider: long, linkUrl: 'javascript:alert(1)', linkLabel: 'unsafe' + long },
      { ...olderDeal, position: 3, linkUrl: null, linkLabel: 'no-url' + long },
    ]);
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) =>
      String(input).startsWith('/api/news/cluster-options') ? optionsPage() : json(results)));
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
      const { pathname, searchParams } = new URL(String(input), 'https://example.com');
      if (pathname === '/api/news/cluster-options') return optionsPage();
      if (searchParams.has('position')) return json(dealPage([currentDeal]));
      return json(dealPage([currentDeal, olderDeal]));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} initialPosition={1} />);
    expect(await screen.findByText('Deal 1')).toBeTruthy();
    expect(screen.queryByText('Deal 2')).toBeNull();
    const params = new URL(lastDealUrl(fetchMock), 'https://example.com').searchParams;
    expect(params.get('position')).toBe('1');
    expect(params.get('clusterCode')).toBe('Cụm mới');
    expect(screen.getByText('Đang xem 1 deal đã chọn · Mã cụm Cụm mới.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả deal' }));
    expect(await screen.findByText('Deal 2')).toBeTruthy();
    const allParams = new URL(lastDealUrl(fetchMock), 'https://example.com').searchParams;
    expect(allParams.has('position')).toBe(false);
    expect(allParams.has('clusterCode')).toBe(false);
    expect(allParams.has('group')).toBe(false);
    expect(screen.queryByText(/Đang xem 1 deal đã chọn/)).toBeNull();
  });

  it('chọn nhóm là bộ lọc tay: bỏ position trước khi áp nhóm', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { pathname, searchParams } = new URL(String(input), 'https://example.com');
      if (pathname === '/api/news/cluster-options') return optionsPage();
      if (searchParams.has('position')) return json(dealPage([currentDeal]));
      if (searchParams.get('group') === 'chat') return json(dealPage([olderDeal]));
      return json(dealPage([]));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} initialPosition={1} />);
    expect(await screen.findByText('Deal 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('combobox', { name: 'Nhóm' }));
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Nhóm' })).getByRole('option', { name: 'Chat & Gói thuê bao' }));
    expect(await screen.findByText('Deal 2')).toBeTruthy();
    const params = new URL(lastDealUrl(fetchMock), 'https://example.com').searchParams;
    expect(params.get('group')).toBe('chat');
    expect(params.get('clusterCode')).toBe(currentDeal.clusterCode);
    expect(params.has('position')).toBe(false);
    expect(screen.queryByText(/Đang xem 1 deal đã chọn/)).toBeNull();
  });

  it.each(['search', 'cluster'])('đổi %s bỏ position trước khi áp bộ lọc mới', async (filter) => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { pathname, searchParams } = new URL(String(input), 'https://example.com');
      if (pathname === '/api/news/cluster-options') return optionsPage();
      if (searchParams.has('position')) return json(dealPage([currentDeal]));
      return json(dealPage([]));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} initialPosition={1} />);
    expect(await screen.findByText('Deal 1')).toBeTruthy();

    if (filter === 'search') {
      fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm kiếm deal' }), { target: { value: 'Không tồn tại' } });
    } else {
      fireEvent.click(screen.getByRole('combobox', { name: 'Cụm tin' }));
      fireEvent.click(await screen.findByRole('option', { name: /Cụm cũ #2/ }));
    }
    expect(await screen.findByText('Không có deal khớp với bộ lọc.')).toBeTruthy();
    const params = new URL(lastDealUrl(fetchMock), 'https://example.com').searchParams;
    expect(params.get('clusterCode')).toBe(filter === 'search' ? currentDeal.clusterCode : olderDeal.clusterCode);
    expect(params.get('q')).toBe(filter === 'search' ? 'Không tồn tại' : null);
    expect(params.has('position')).toBe(false);
    expect(screen.queryByText(/Đang xem 1 deal đã chọn/)).toBeNull();
  });

  it('position không còn: trạng thái rỗng theo bộ lọc kèm đường Xem tất cả deal', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const { pathname, searchParams } = new URL(String(input), 'https://example.com');
      if (pathname === '/api/news/cluster-options') return optionsPage();
      if (searchParams.has('position')) return json(dealPage([]));
      return json(dealPage([currentDeal, olderDeal]));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsDeals initialCode={currentDeal.clusterCode} initialPosition={999} />);
    expect(await screen.findByText('Deal đã chọn không còn trong dữ liệu đồng bộ.')).toBeTruthy();
    expect(screen.getByText('Đang xem 1 deal đã chọn · Mã cụm Cụm mới.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả deal' }));
    expect(await screen.findByText('Deal 2')).toBeTruthy();
    const params = new URL(lastDealUrl(fetchMock), 'https://example.com').searchParams;
    expect(params.has('position')).toBe(false);
    expect(params.has('clusterCode')).toBe(false);
  });
});
