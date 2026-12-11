import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NewsClusters as NewsClustersPanel } from './news-clusters';
import { cluster, json, page, requestedUrls, stubFetch, twoClusters } from './news-clusters-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function NewsClusters() {
  return <NewsClustersPanel onViewDeal={() => undefined} />;
}

/** Panel cụm đang chọn (`section` có aria-label theo mã cụm). */
const panel = (code: string) => screen.getByRole('region', { name: `Cụm tin ${code}` });

/** Card cụm theo tiêu đề — tiêu đề cũng nằm trong panel nên phải scope về button. */
const cardByTitle = (title: string) => screen.getAllByRole('button', { name: new RegExp(title) })[0]!;

describe('NewsClusters: danh sách và trạng thái', () => {
  it('gọi đúng endpoint phân trang 5 cụm và giữ thứ tự mới nhất của API; cụm đầu trang chọn sẵn', async () => {
    const fetchMock = stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    expect(requestedUrls(fetchMock)[0]).toBe('/api/news/clusters?page=1&pageSize=5');
    expect(within(panel('Cum tin #2')).getByText('Tiêu đề Cum tin #2')).toBeTruthy();
    const cards = screen.getAllByRole('button', { name: /Tiêu đề Cum tin/ });
    expect(cards).toHaveLength(2);
    expect(cards[0].getAttribute('aria-pressed')).toBe('true');
    expect(cards[1].getAttribute('aria-pressed')).toBe('false');
    expect(within(cards[0]).getByText('12/12/2026')).toBeTruthy();
    expect(within(cards[1]).getByText('10/12/2026')).toBeTruthy();
  });

  it('đang tải: vùng aria-busy có nhãn Cụm tin', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    render(<NewsClusters />);
    expect(screen.getByLabelText('Cụm tin').getAttribute('aria-busy')).toBe('true');
  });

  it('lỗi API: báo lỗi và Thử lại tải được', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async () => (fail ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json(twoClusters))));
    render(<NewsClusters />);
    expect(await screen.findByText('Không tải được Cụm tin.')).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' })).toBeTruthy();
  });

  it('API trả 0 cụm (chưa từng đồng bộ): trạng thái rỗng, không có chú thích đồng bộ', async () => {
    stubFetch(page([], 0, { lastSyncedAt: null }));
    render(<NewsClusters />);
    expect(await screen.findByText('Chưa có dữ liệu Cụm tin. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.')).toBeTruthy();
    expect(screen.queryByText(/Đồng bộ lần cuối/)).toBeNull();
  });

  it('trang vượt quá (data rỗng, total > 0) không báo là chưa đồng bộ và có nút về trang đầu', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      json(String(input).includes('page=2') ? page([], 7) : page([cluster('Cum tin #2', '2026-12-12', [])], 7)),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    expect(await screen.findByText('Không còn cụm tin ở trang này.')).toBeTruthy();
    expect(screen.queryByText(/Chưa có dữ liệu Cụm tin/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Về trang đầu' }));
    expect(await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' })).toBeTruthy();
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=1&pageSize=5');
  });

  it('chú thích đồng bộ theo lastSyncedAt của cụm tin', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    expect(await screen.findByText('Đồng bộ lần cuối: 08/12/2026 01:05')).toBeTruthy();
  });
});

describe('NewsClusters: chọn cụm và panel (CR-047)', () => {
  it('(iii) tổng số cụm lấy từ pagination.total, không phải số cụm của trang', async () => {
    stubFetch(page([cluster('Cum tin #2', '2026-12-12', [])], 7));
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    expect(screen.getByText('7 cụm')).toBeTruthy();
    expect(screen.queryByText('1 cụm')).toBeNull();
  });

  it('chọn card đổi panel đúng cụm, aria-pressed đúng một card, không tải lại trang', async () => {
    const fetchMock = stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    const cardOf2 = cardByTitle('Tiêu đề Cum tin #2');
    const cardOf1 = cardByTitle('Tiêu đề Cum tin #1');
    expect(cardOf2.getAttribute('aria-pressed')).toBe('true');
    expect(cardOf1.getAttribute('aria-pressed')).toBe('false');
    const requests = requestedUrls(fetchMock).length;

    fireEvent.click(cardOf1);
    expect(within(panel('Cum tin #1')).getByText('Tiêu đề Cum tin #1')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Cụm tin Cum tin #2' })).toBeNull();
    expect(cardOf1.getAttribute('aria-pressed')).toBe('true');
    expect(cardOf2.getAttribute('aria-pressed')).toBe('false');
    expect(requestedUrls(fetchMock).length).toBe(requests);
  });

  it('card có mã, ngày, tiêu đề, badge đếm từng nhóm; badge Mới chỉ ở cụm đầu trang 1', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    const cardOf2 = cardByTitle('Tiêu đề Cum tin #2');
    expect(within(cardOf2).getByText('Cum tin #2')).toBeTruthy();
    expect(within(cardOf2).getByText('12/12/2026')).toBeTruthy();
    expect(within(cardOf2).getByText('2 Ảnh (API)')).toBeTruthy();
    expect(within(cardOf2).getByText('1 Chat & Sub')).toBeTruthy();
    expect(within(cardOf2).getByText('Mới')).toBeTruthy();
    const cardOf1 = cardByTitle('Tiêu đề Cum tin #1');
    expect(within(cardOf1).getByText('1 Ảnh (API)')).toBeTruthy();
    expect(within(cardOf1).getByText('0 Chat & Sub')).toBeTruthy();
    expect(within(cardOf1).queryByText('Mới')).toBeNull();
  });

  it('(ii) badge "Mới" vắng ở trang 2 — chỉ cụm đầu trang 1 có badge', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      json(String(input).includes('page=2')
        ? page([cluster('Cum tin #3', '2026-12-11', [])], 7, { pagination: { page: 2, pageSize: 5, total: 7, totalPages: 2 } })
        : page([cluster('Cum tin #2', '2026-12-12', [])], 7, { pagination: { page: 1, pageSize: 5, total: 7, totalPages: 2 } })),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    expect(within(cardByTitle('Tiêu đề Cum tin #2')).getByText('Mới')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #3' });
    expect(screen.queryByText('Mới')).toBeNull();
  });

  it('bấm Xem deal trong panel gọi onViewDeal đúng (mã cụm, position)', async () => {
    stubFetch(twoClusters);
    const onViewDeal = vi.fn();
    render(<NewsClustersPanel onViewDeal={onViewDeal} />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    const viewButtons = within(panel('Cum tin #2')).getAllByRole('button', { name: 'Xem deal' });
    expect(viewButtons).toHaveLength(3);
    fireEvent.click(viewButtons[0]);
    expect(onViewDeal).toHaveBeenCalledWith('Cum tin #2', 1);
    fireEvent.click(viewButtons[1]);
    expect(onViewDeal).toHaveBeenLastCalledWith('Cum tin #2', 3);
  });
});

describe('NewsClusters: phân trang', () => {
  it('Cũ hơn gọi trang 2; Mới hơn bị khoá ở trang 1 và quay lại được', async () => {
    const fetchMock = stubFetch(page([cluster('Cum tin #2', '2026-12-12', [])], 7));
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    const newer = screen.getByRole('button', { name: 'Mới hơn' });
    expect((newer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=2&pageSize=5');
    fireEvent.click(screen.getByRole('button', { name: 'Mới hơn' }));
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=1&pageSize=5');
  });

  it('ở trang cuối, Cũ hơn bị khoá', async () => {
    stubFetch(page([cluster('Cum tin #2', '2026-12-12', [])], 5));
    render(<NewsClusters />);
    await screen.findByRole('region', { name: 'Cụm tin Cum tin #2' });
    expect((screen.getByRole('button', { name: 'Cũ hơn' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
