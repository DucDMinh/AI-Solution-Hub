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
const unavailable = () => json({ error: { code: 'SYNC_SCHEDULE_NOT_CONFIGURED' } }, 503);
const idle = () => json({ data: { status: 'idle', lastSyncAt: null, newAdded: 0, logs: [] } });
const schedulePath = '/api/sync/schedule';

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

  it('hiện lần gần nhất và nhật ký; 503 báo chưa cấu hình', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path === '/api/sync') return json({ error: { code: 'SYNC_NOT_CONFIGURED', message: 'x' } }, 503);
      if (path === schedulePath) return unavailable();
      return json({ data: { status: 'failed', lastSyncAt: log.startedAt, newAdded: 2, logs: [log] } });
    }));
    render(<SyncScreen />);
    expect(await screen.findByText('Lần gần nhất: 08/12/2026 01:05')).toBeTruthy();
    expect(screen.getByText('Dòng 4 thiếu tiêu đề')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect(await screen.findByText('Chưa cấu hình Google Sheet')).toBeTruthy();
  });

  it('rỗng và lỗi tải', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === schedulePath ? unavailable() : idle()));
    render(<SyncScreen />);
    expect(await screen.findByText('Chưa có lượt đồng bộ nào.')).toBeTruthy();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === schedulePath
      ? unavailable()
      : json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)));
    render(<SyncScreen />);
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });

  it('nạp lịch Render, lưu ba mốc và hiển thị lịch đã đọc lại', async () => {
    const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
      if (path !== schedulePath) return idle();
      return init?.method === 'PATCH'
        ? json({ data: { times: ['01:15', '08:15', '14:15'] } })
        : json({ data: { times: ['08:15', '14:15', '20:15'] } });
    });
    vi.stubGlobal('fetch', fetcher);
    render(<SyncScreen />);
    const third = await screen.findByLabelText<HTMLInputElement>('Giờ 3');
    expect(third.value).toBe('20:15');
    fireEvent.change(third, { target: { value: '01:15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu lịch' }));
    expect(await screen.findByText('Đã lưu lịch đồng bộ.')).toBeTruthy();
    expect(fetcher).toHaveBeenCalledWith(schedulePath, expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ times: ['08:15', '14:15', '01:15'] }),
    }));
    expect(screen.getByLabelText<HTMLInputElement>('Giờ 1').value).toBe('01:15');
  });

  it('Đồng bộ ngay làm mới cả Header, không xoá giờ đang sửa, không dựng lại bảng', async () => {
    let latest = { ...log, status: 'success', finishedAt: log.startedAt, errorMessage: null };
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path === schedulePath) return json({ data: { times: ['08:15', '14:15', '20:15'] } });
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
    const third = await screen.findByLabelText<HTMLInputElement>('Giờ 3');
    fireEvent.change(third, { target: { value: '01:15' } });
    const table = await screen.findByRole('table');
    expect(await screen.findByText('2 mới')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect(await screen.findByText('8 mới')).toBeTruthy();
    expect(await screen.findByText('Lần gần nhất: 08/12/2026 09:30')).toBeTruthy();
    expect(screen.getByRole('table')).toBe(table);
    expect(screen.getByLabelText('Giờ 3')).toBe(third);
    expect(third.value).toBe('01:15');
  });

  it('ẩn biểu mẫu khi chưa cấu hình và giữ Sync Now', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === schedulePath ? unavailable() : idle()));
    render(<SyncScreen />);
    expect(await screen.findByText('Chưa cấu hình chỉnh lịch đồng bộ trên Render.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lưu lịch' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Đồng bộ ngay' })).toBeTruthy();
  });

  it('giữ bản nháp khi Render không xác nhận lịch', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path !== schedulePath) return idle();
      return init?.method === 'PATCH'
        ? json({ error: { code: 'SYNC_SCHEDULE_UNCONFIRMED', message: 'Render chưa xác nhận lịch đã yêu cầu.' } }, 502)
        : json({ data: { times: ['08:15', '14:15', '20:15'] } });
    }));
    render(<SyncScreen />);
    const third = await screen.findByLabelText<HTMLInputElement>('Giờ 3');
    fireEvent.change(third, { target: { value: '01:15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu lịch' }));
    expect(await screen.findByText('Render chưa xác nhận lịch đã yêu cầu.')).toBeTruthy();
    expect(screen.queryByText('Đã lưu lịch đồng bộ.')).toBeNull();
    expect(third.value).toBe('01:15');
  });
});
