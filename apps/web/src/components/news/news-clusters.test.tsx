import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NewsClusters } from './news-clusters';
import { cluster, json, page, requestedUrls, stubFetch, twoClusters } from './news-clusters-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('NewsClusters: danh sách và trạng thái', () => {
  it('gọi đúng endpoint phân trang 5 cụm và giữ thứ tự mới nhất của API; cụm đầu mở, cụm khác thu gọn', async () => {
    const fetchMock = stubFetch(twoClusters);
    const { container } = render(<NewsClusters />);
    expect(await screen.findByText('Tiêu đề Cum tin #2')).toBeTruthy();
    expect(requestedUrls(fetchMock)[0]).toBe('/api/news/clusters?page=1&pageSize=5');
    const details = Array.from(container.querySelectorAll('details'));
    expect(details.map((item) => item.open)).toEqual([true, false]);
    expect(screen.getByText('12/12/2026')).toBeTruthy();
    expect(screen.getByText('10/12/2026')).toBeTruthy();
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
    expect(await screen.findByText('Tiêu đề Cum tin #2')).toBeTruthy();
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
    await screen.findByText('Tiêu đề Cum tin #2');
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    expect(await screen.findByText('Không còn cụm tin ở trang này.')).toBeTruthy();
    expect(screen.queryByText(/Chưa có dữ liệu Cụm tin/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Về trang đầu' }));
    expect(await screen.findByText('Tiêu đề Cum tin #2')).toBeTruthy();
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=1&pageSize=5');
  });

  it('chú thích đồng bộ theo lastSyncedAt của cụm tin', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    expect(await screen.findByText('Đồng bộ lần cuối: 08/12/2026 01:05')).toBeTruthy();
  });
});

describe('NewsClusters: lọc và phân trang', () => {
  it('bộ lọc chung: Ảnh (API) chỉ giữ deal nhóm ảnh, số deal ở đầu cụm không đổi', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    fireEvent.click(screen.getByRole('button', { name: 'Ảnh (API)' }));
    expect(screen.getByRole('button', { name: 'Ảnh (API)' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Deal 1')).toBeTruthy();
    expect(screen.queryByText('Deal 2')).toBeNull();
    expect(screen.getByText('3 deal')).toBeTruthy();
  });

  it('nhóm không có deal trong cụm hiện thông báo', async () => {
    stubFetch(twoClusters);
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #1');
    fireEvent.click(screen.getByRole('button', { name: 'Chat & Sub' }));
    expect(screen.getAllByText('Cụm này không có deal thuộc nhóm Chat & Sub.').length).toBe(1);
  });

  it('Cũ hơn gọi trang 2; Mới hơn bị khoá ở trang 1 và quay lại được', async () => {
    const fetchMock = stubFetch(page([cluster('Cum tin #2', '2026-12-12', [])], 7));
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    const newer = screen.getByRole('button', { name: 'Mới hơn' });
    expect((newer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cũ hơn' }));
    await screen.findByText('Tiêu đề Cum tin #2');
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=2&pageSize=5');
    fireEvent.click(screen.getByRole('button', { name: 'Mới hơn' }));
    await screen.findByText('Tiêu đề Cum tin #2');
    expect(requestedUrls(fetchMock).at(-1)).toBe('/api/news/clusters?page=1&pageSize=5');
  });

  it('ở trang cuối, Cũ hơn bị khoá', async () => {
    stubFetch(page([cluster('Cum tin #2', '2026-12-12', [])], 5));
    render(<NewsClusters />);
    await screen.findByText('Tiêu đề Cum tin #2');
    expect((screen.getByRole('button', { name: 'Cũ hơn' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
