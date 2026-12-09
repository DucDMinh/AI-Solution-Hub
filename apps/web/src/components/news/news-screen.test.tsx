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

function stubNews(data: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => json({ data })));
}

const full = { groups: { image: rows('Anh', 13), chat: rows('Chat', 12) }, lastSyncedAt: '2026-12-07T18:05:00.000Z' };

const dataRows = () => screen.getAllByRole('row').length - 1;

describe('NewsScreen', () => {
  it('mặc định Mô hình ảnh: 9 cột, 13 dòng, giá và ngày được định dạng, chú thích lần đồng bộ', async () => {
    stubNews(full);
    render(<NewsScreen />);
    expect(await screen.findByText('Anh NCC 1')).toBeTruthy();
    expect(screen.getAllByRole('columnheader')).toHaveLength(9);
    expect(dataRows()).toBe(13);
    expect(screen.getAllByText('09/12/2026').length).toBe(13);
    expect(screen.getByText('$0.0011')).toBeTruthy();
    expect(screen.getAllByText('$1,000.00').length).toBe(12);
    expect(screen.getByText('N/A')).toBeTruthy();
    expect(screen.getByText('Đồng bộ lần cuối: 08/12/2026 01:05')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Mô hình ảnh' }).getAttribute('aria-selected')).toBe('true');
  });

  it('chuyển sang Chat & Gói thuê bao: 10 cột, 12 dòng, nhãn đúng', async () => {
    stubNews(full);
    render(<NewsScreen />);
    await screen.findByText('Anh NCC 1');
    fireEvent.click(screen.getByRole('tab', { name: 'Chat & Gói thuê bao' }));
    expect(screen.getByText('Chat NCC 12')).toBeTruthy();
    expect(screen.queryByText('Anh NCC 1')).toBeNull();
    expect(screen.getAllByRole('columnheader')).toHaveLength(10);
    expect(screen.getByRole('columnheader', { name: 'Giá đầu ra (/1M, USD)' })).toBeTruthy();
    expect(dataRows()).toBe(12);
    expect(screen.getAllByText('$0.11').length).toBe(12);
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(screen.getByRole('tab', { name: 'Chat & Gói thuê bao' }).id);
    expect(within(panel).getByRole('region')).toBeTruthy();
  });

  it('bàn phím: mũi tên đổi tab và giữ focus trên tab mới', async () => {
    stubNews(full);
    render(<NewsScreen />);
    await screen.findByText('Anh NCC 1');
    const image = screen.getByRole('tab', { name: 'Mô hình ảnh' });
    const chat = screen.getByRole('tab', { name: 'Chat & Gói thuê bao' });
    expect(image.tabIndex).toBe(0);
    expect(chat.tabIndex).toBe(-1);
    image.focus();
    fireEvent.keyDown(image, { key: 'ArrowRight' });
    expect(chat.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chat);
    fireEvent.keyDown(chat, { key: 'ArrowRight' });
    expect(image.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(image);
    fireEvent.keyDown(image, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(chat);
  });

  it('bàn phím: End về tab cuối, Home về tab đầu, phím khác không đổi tab', async () => {
    stubNews(full);
    render(<NewsScreen />);
    await screen.findByText('Anh NCC 1');
    const image = screen.getByRole('tab', { name: 'Mô hình ảnh' });
    const chat = screen.getByRole('tab', { name: 'Chat & Gói thuê bao' });
    image.focus();
    fireEvent.keyDown(image, { key: 'End' });
    expect(chat.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chat);
    fireEvent.keyDown(chat, { key: 'a' });
    expect(chat.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(chat, { key: 'Home' });
    expect(image.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(image);
  });

  it('một nhóm rỗng: nhóm kia vẫn hiện dòng, nhóm rỗng báo chưa có dữ liệu và chú thích đồng bộ giữ nguyên', async () => {
    stubNews({ groups: { image: rows('Anh', 13), chat: [] }, lastSyncedAt: '2026-12-07T18:05:00.000Z' });
    render(<NewsScreen />);
    expect(await screen.findByText('Anh NCC 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Chat & Gói thuê bao' }));
    expect(screen.getByText('Chưa có dữ liệu Tin tức. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.')).toBeTruthy();
    expect(screen.queryByText('Anh NCC 1')).toBeNull();
    expect(screen.getByText('Đồng bộ lần cuối: 08/12/2026 01:05')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Mô hình ảnh' }));
    expect(screen.getByText('Anh NCC 1')).toBeTruthy();
  });

  it('rỗng: báo chưa có dữ liệu, không có chú thích đồng bộ', async () => {
    stubNews({ groups: { image: [], chat: [] }, lastSyncedAt: null });
    render(<NewsScreen />);
    expect(await screen.findByText('Chưa có dữ liệu Tin tức. Dữ liệu sẽ tự cập nhật theo lịch đồng bộ.')).toBeTruthy();
    expect(screen.queryByText(/Đồng bộ lần cuối/)).toBeNull();
  });

  it('đang tải rồi lỗi: có nút Thử lại và tải lại được', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async () => (fail ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json({ data: full }))));
    render(<NewsScreen />);
    expect(screen.getByLabelText('Tin tức Mô hình ảnh').getAttribute('aria-busy')).toBe('true');
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByText('Anh NCC 1')).toBeTruthy();
  });
});
