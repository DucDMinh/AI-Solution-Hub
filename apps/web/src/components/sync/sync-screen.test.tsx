import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SyncStatus } from '@/components/layout/sync-status';
import { formatVnDateTime, SyncScreen } from './sync-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const log = {
  id: '1',
  startedAt: '2026-12-07T18:05:00.000Z',
  status: 'failed',
  totalRows: 3,
  newAdded: 2,
  updatedRows: 1,
  restoredRows: 0,
  errorMessage: 'Dòng 4 thiếu tiêu đề',
};

describe('SyncScreen', () => {
  it('đổi sang giờ Việt Nam, qua ngày', () => {
    expect(formatVnDateTime('2026-12-07T18:05:00.000Z')).toBe('08/12/2026 01:05');
  });

  it('hiện lần gần nhất và lỗi lượt gần nhất; 503 báo chưa cấu hình', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path === '/api/sync') return json({ error: { code: 'SYNC_NOT_CONFIGURED', message: 'x' } }, 503);
      return json({ data: { status: 'failed', lastSyncAt: log.startedAt, newAdded: 2, logs: [log] } });
    }));
    render(<SyncScreen />);
    expect(await screen.findByText('Lần gần nhất: 08/12/2026 01:05')).toBeTruthy();
    expect(await screen.findByText('Dòng 4 thiếu tiêu đề')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect(await screen.findByText('Chưa cấu hình Google Sheet')).toBeTruthy();
  });

  it('rỗng và lỗi tải', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ data: { status: 'idle', lastSyncAt: null, newAdded: 0, logs: [] } })));
    render(<SyncScreen />);
    expect(await screen.findByText('Chưa đồng bộ lần nào')).toBeTruthy();
    expect(screen.getByText('Số mới: 0')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)));
    render(<SyncScreen />);
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });

  it('Đồng bộ ngay làm mới cả Header và lần gần nhất, không dựng bảng', async () => {
    let latest = { ...log, status: 'success', finishedAt: log.startedAt, errorMessage: null };
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        latest = { ...latest, id: '2', newAdded: 8, finishedAt: '2026-12-08T02:30:00.000Z' };
        return json({ data: latest });
      }
      return json({ data: { status: 'success', lastSyncAt: latest.finishedAt, newAdded: latest.newAdded, logs: [latest] } });
    }));
    render(
      <>
        <SyncStatus pathname="/sync" />
        <SyncScreen />
      </>,
    );
    expect(await screen.findByText('2 mới')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect(await screen.findByText('8 mới')).toBeTruthy();
    expect(await screen.findByText('Lần gần nhất: 08/12/2026 09:30')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('Tin tức lỗi: thông báo nêu rõ Tin tức, Solutions vẫn báo thành công; Header có chữ "Tin tức lỗi"', async () => {
    const news = { status: 'failed', totalRows: 0, importedRows: 0, errorMessage: 'Thiếu cột Tiêu đề' };
    const done = { ...log, status: 'success', finishedAt: log.startedAt, errorMessage: null, news };
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json({ data: done });
      return json({ data: { status: 'success', lastSyncAt: done.finishedAt, newAdded: 2, logs: [done] } });
    }));
    render(
      <>
        <SyncStatus pathname="/sync" />
        <SyncScreen />
      </>,
    );
    expect(await screen.findByText('Tin tức lỗi')).toBeTruthy();
    expect(screen.getByText('Tin tức: Thiếu cột Tiêu đề')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Đồng bộ xong: 2 mới, 1 cập nhật, 0 khôi phục.');
    expect(alert.textContent).toContain('Tin tức thất bại: Thiếu cột Tiêu đề');
  });

  it('Tin tức thành công: thông báo thêm số dòng; chỉ lỗi lượt gần nhất hiện, lượt cũ không hiện', async () => {
    const news = { status: 'success', totalRows: 5, importedRows: 5, errorMessage: null };
    const withNews = { ...log, id: '2', news };
    const legacy = { ...log, id: '1', errorMessage: 'Dòng 9 sai', news: null };
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json({ data: { ...withNews, status: 'success', errorMessage: null } });
      return json({ data: { status: 'failed', lastSyncAt: log.startedAt, newAdded: 2, logs: [withNews, legacy] } });
    }));
    render(<SyncScreen />);
    expect(await screen.findByText('Dòng 4 thiếu tiêu đề')).toBeTruthy();
    expect(screen.queryByText('Dòng 9 sai')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('Tin tức lỗi')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Tin tức: 5 dòng.');
  });

  it('Solutions thất bại + Tin tức thành công: thông báo có dấu chấm phân cách, lỗi lượt gần nhất chỉ ghi Solutions', async () => {
    const news = { status: 'success', totalRows: 5, importedRows: 5, errorMessage: null };
    const failedRun = { ...log, errorMessage: 'Sheet lỗi', news };
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json({ data: failedRun });
      return json({ data: { status: 'failed', lastSyncAt: log.startedAt, newAdded: 2, logs: [failedRun] } });
    }));
    render(<SyncScreen />);
    expect(await screen.findByText('Sheet lỗi')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Đồng bộ thất bại: Sheet lỗi. Tin tức: 5 dòng.');
  });

  it('cả hai nguồn lỗi: dấu chấm không bị nhân đôi, lỗi lượt gần nhất có hai dòng "Giải pháp:" và "Tin tức:"', async () => {
    const news = { status: 'failed', totalRows: 0, importedRows: 0, errorMessage: 'Thiếu cột Tiêu đề' };
    const both = { ...log, errorMessage: 'Sheet lỗi.', news };
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json({ data: both });
      return json({ data: { status: 'failed', lastSyncAt: log.startedAt, newAdded: 2, logs: [both] } });
    }));
    render(<SyncScreen />);
    expect(await screen.findByText('Giải pháp: Sheet lỗi.')).toBeTruthy();
    expect(screen.getByText('Tin tức: Thiếu cột Tiêu đề')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Đồng bộ thất bại: Sheet lỗi. Tin tức thất bại: Thiếu cột Tiêu đề');
  });

  it('Tin tức bỏ qua: không lỗi, thông báo và Header không nhắc tới Tin tức', async () => {
    const skipped = { status: 'skipped', totalRows: 0, importedRows: 0, errorMessage: null };
    const done = { ...log, status: 'success', finishedAt: log.startedAt, errorMessage: null, news: skipped };
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json({ data: done });
      return json({ data: { status: 'success', lastSyncAt: done.finishedAt, newAdded: 2, logs: [done] } });
    }));
    render(
      <>
        <SyncStatus pathname="/sync" />
        <SyncScreen />
      </>,
    );
    expect(await screen.findByText('Lần gần nhất: 08/12/2026 01:05')).toBeTruthy();
    expect(screen.queryByText('Tin tức lỗi')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect((await screen.findByRole('status')).textContent).toBe('Đồng bộ xong: 2 mới, 1 cập nhật, 0 khôi phục.');
  });

  it('không có news: thông báo và Header giữ nguyên chữ cũ', async () => {
    const done = { ...log, status: 'success', finishedAt: log.startedAt, errorMessage: null };
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json({ data: done });
      return json({ data: { status: 'success', lastSyncAt: done.finishedAt, newAdded: 2, logs: [done] } });
    }));
    render(
      <>
        <SyncStatus pathname="/sync" />
        <SyncScreen />
      </>,
    );
    expect(await screen.findByText('2 mới')).toBeTruthy();
    expect(screen.queryByText('Tin tức lỗi')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('Đồng bộ xong: 2 mới, 1 cập nhật, 0 khôi phục.');
  });
});
