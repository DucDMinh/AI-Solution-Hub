import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { NewsRowDTO } from '@aih/contracts';
import { NewsScreen } from './news-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function rows(prefix: string, count: number, extra: Partial<NewsRowDTO> = {}): NewsRowDTO[] {
  return Array.from({ length: count }, (_, index) => ({
    position: index + 1,
    updatedOn: '2026-12-09',
    provider: `${prefix} NCC ${index + 1}`,
    model: `${prefix} model ${index + 1}`,
    kind: 'API',
    priceMain: index === 0 ? '0.0011' : '1000',
    priceSecondary: prefix === 'Chat' ? '0.11' : null,
    costEstimate: index === 0 ? 'N/A' : '5',
    offer: '',
    note: 'Ghi chú',
    source: 'example.com/pricing',
    ...extra,
  }));
}

const full = { groups: { image: rows('Anh', 13), chat: rows('Chat', 12) }, lastSyncedAt: '2026-12-07T18:05:00.000Z' };
const emptyNews = { groups: { image: [], chat: [] }, lastSyncedAt: null };
const emptyClusters = { data: [], pagination: { page: 1, pageSize: 5, total: 0, totalPages: 0 }, lastSyncedAt: null };
const emptyDeals = { ...emptyClusters, pagination: { ...emptyClusters.pagination, pageSize: 20 } };
const oneCluster = {
  data: [
    {
      code: 'Cum tin #1',
      updatedOn: '2026-12-10',
      title: 'Cụm đầu tiên',
      imageSummary: 'Ảnh',
      chatSummary: 'Chat',
      digest: 'Bài tổng hợp',
      deals: [],
    },
  ],
  pagination: { page: 1, pageSize: 5, total: 1, totalPages: 1 },
  lastSyncedAt: '2026-12-01T00:00:00.000Z',
};

/** Trả theo URL: `/api/news/clusters` kiểm trước vì `/api/news` là tiền tố của nó. */
function stubFetch({ news = full, clusters = emptyClusters, clustersStatus = 200 }: { news?: unknown; clusters?: unknown; clustersStatus?: number } = {}) {
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith('/api/news/clusters')) return clustersStatus === 200 ? json(clusters) : json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, clustersStatus);
    if (url.startsWith('/api/news/deals')) return json(emptyDeals);
    return json({ data: news });
  }));
}

const dataRows = () => screen.getAllByRole('row').length - 1;
const priceTab = (name: 'Mô hình ảnh' | 'Chat & Gói thuê bao') => screen.getByRole('tab', { name });

describe('NewsScreen', () => {
  it('mặc định tab Cụm tin, bốn tab theo thứ tự, chú thích đồng bộ lấy từ cụm tin', async () => {
    stubFetch({ clusters: oneCluster });
    render(<NewsScreen />);
    expect(await screen.findByText('Cụm đầu tiên')).toBeTruthy();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Cụm tin', 'Deal Giảm Giá Chi Tiết', 'Mô hình ảnh', 'Chat & Gói thuê bao']);
    expect(screen.getByRole('tab', { name: 'Cụm tin' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Đồng bộ lần cuối: 01/12/2026 07:00')).toBeTruthy();
  });

  it('Mô hình ảnh: 9 cột, 13 dòng, giá và ngày được định dạng, chú thích lấy từ /api/news', async () => {
    stubFetch();
    render(<NewsScreen />);
    fireEvent.click(priceTab('Mô hình ảnh'));
    expect(await screen.findByText('Anh NCC 1')).toBeTruthy();
    expect(screen.getAllByRole('columnheader')).toHaveLength(9);
    expect(dataRows()).toBe(13);
    expect(screen.getAllByText('09/12/2026').length).toBe(13);
    expect(screen.getByText('$0.0011')).toBeTruthy();
    expect(screen.getAllByText('$1,000.00').length).toBe(12);
    expect(screen.getByText('N/A')).toBeTruthy();
    expect(screen.getByText('Đồng bộ lần cuối: 08/12/2026 01:05')).toBeTruthy();
    expect(priceTab('Mô hình ảnh').getAttribute('aria-selected')).toBe('true');
  });

  it('chuyển sang Chat & Gói thuê bao: 10 cột, 12 dòng, nhãn đúng', async () => {
    stubFetch();
    render(<NewsScreen />);
    fireEvent.click(priceTab('Mô hình ảnh'));
    await screen.findByText('Anh NCC 1');
    fireEvent.click(priceTab('Chat & Gói thuê bao'));
    expect(screen.getByText('Chat NCC 12')).toBeTruthy();
    expect(screen.queryByText('Anh NCC 1')).toBeNull();
    expect(screen.getAllByRole('columnheader')).toHaveLength(10);
    expect(screen.getByRole('columnheader', { name: 'Giá đầu ra (/1M, USD)' })).toBeTruthy();
    expect(dataRows()).toBe(12);
    expect(screen.getAllByText('$0.11').length).toBe(12);
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(priceTab('Chat & Gói thuê bao').id);
    expect(within(panel).getByRole('region')).toBeTruthy();
  });

  it('bàn phím: mũi tên vòng qua bốn tab và giữ focus trên tab mới', async () => {
    stubFetch();
    render(<NewsScreen />);
    const clusters = screen.getByRole('tab', { name: 'Cụm tin' });
    const deals = screen.getByRole('tab', { name: 'Deal Giảm Giá Chi Tiết' });
    const image = priceTab('Mô hình ảnh');
    const chat = priceTab('Chat & Gói thuê bao');
    expect(clusters.tabIndex).toBe(0);
    expect(image.tabIndex).toBe(-1);
    clusters.focus();
    fireEvent.keyDown(clusters, { key: 'ArrowRight' });
    expect(deals.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(deals);
    fireEvent.keyDown(deals, { key: 'ArrowRight' });
    expect(image.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(image);
    fireEvent.keyDown(image, { key: 'ArrowRight' });
    expect(chat.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chat);
    fireEvent.keyDown(chat, { key: 'ArrowRight' });
    expect(clusters.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(clusters);
    fireEvent.keyDown(clusters, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(chat);
  });

  it('bàn phím: End về tab cuối, Home về tab đầu, phím khác không đổi tab', async () => {
    stubFetch();
    render(<NewsScreen />);
    const clusters = screen.getByRole('tab', { name: 'Cụm tin' });
    const chat = priceTab('Chat & Gói thuê bao');
    clusters.focus();
    fireEvent.keyDown(clusters, { key: 'End' });
    expect(chat.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chat);
    fireEvent.keyDown(chat, { key: 'a' });
    expect(chat.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(chat, { key: 'Home' });
    expect(clusters.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(clusters);
  });

  it('một nhóm giá rỗng: nhóm kia vẫn hiện dòng, nhóm rỗng báo chưa có dữ liệu và chú thích đồng bộ giữ nguyên', async () => {
    stubFetch({ news: { groups: { image: rows('Anh', 13), chat: [] }, lastSyncedAt: '2026-12-07T18:05:00.000Z' } });
    render(<NewsScreen />);
    fireEvent.click(priceTab('Mô hình ảnh'));
    expect(await screen.findByText('Anh NCC 1')).toBeTruthy();
    fireEvent.click(priceTab('Chat & Gói thuê bao'));
    expect(screen.getByText('Chưa có dữ liệu Tin tức. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.')).toBeTruthy();
    expect(screen.queryByText('Anh NCC 1')).toBeNull();
    expect(screen.getByText('Đồng bộ lần cuối: 08/12/2026 01:05')).toBeTruthy();
    fireEvent.click(priceTab('Mô hình ảnh'));
    expect(screen.getByText('Anh NCC 1')).toBeTruthy();
  });

  it('bảng giá rỗng: báo chưa có dữ liệu, không có chú thích đồng bộ', async () => {
    stubFetch({ news: emptyNews });
    render(<NewsScreen />);
    fireEvent.click(priceTab('Mô hình ảnh'));
    expect(await screen.findByText('Chưa có dữ liệu Tin tức. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.')).toBeTruthy();
    expect(screen.queryByText(/Đồng bộ lần cuối/)).toBeNull();
  });

  it('bảng giá đang tải rồi lỗi: có nút Thử lại và tải lại được', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      if (String(input).startsWith('/api/news/clusters')) return json(emptyClusters);
      return fail ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json({ data: full });
    }));
    render(<NewsScreen />);
    fireEvent.click(priceTab('Mô hình ảnh'));
    expect(screen.getByLabelText('Tin tức Mô hình ảnh').getAttribute('aria-busy')).toBe('true');
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByText('Anh NCC 1')).toBeTruthy();
  });

  it('lỗi API cụm tin không làm hỏng hai tab giá', async () => {
    stubFetch({ clustersStatus: 500 });
    render(<NewsScreen />);
    expect(await screen.findByText('Không tải được Cụm tin.')).toBeTruthy();
    fireEvent.click(priceTab('Mô hình ảnh'));
    expect(await screen.findByText('Anh NCC 1')).toBeTruthy();
    fireEvent.click(priceTab('Chat & Gói thuê bao'));
    expect(screen.getByText('Chat NCC 1')).toBeTruthy();
  });

  it('API cụm trả 0 cụm: tab Cụm tin báo rỗng, hai tab giá không đổi', async () => {
    stubFetch({ clusters: emptyClusters });
    render(<NewsScreen />);
    expect(await screen.findByText('Chưa có dữ liệu Cụm tin. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.')).toBeTruthy();
    fireEvent.click(priceTab('Mô hình ảnh'));
    expect(await screen.findByText('Anh NCC 1')).toBeTruthy();
    expect(screen.getByText('Đồng bộ lần cuối: 08/12/2026 01:05')).toBeTruthy();
  });
});
