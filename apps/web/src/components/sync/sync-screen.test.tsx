import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SyncStatus } from '@/components/layout/sync-status';
import { formatVnDateTime } from './sync-status-data';
import { SyncScreen } from './sync-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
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

const schedule = { times: ['06:00', '12:00'], cron: '0 23,5 * * *', jobExists: true, readable: true, editable: true };
const idle = { status: 'idle', lastSyncAt: null, newAdded: 0, logs: [] };

/**
 * GET lịch lấy `getSchedule` (hàm thì gọi để lấy bản mới sau khi lưu);
 * status và các POST khác do `handler`.
 */
function stub(handler: (path: string, init?: RequestInit) => Response | Promise<Response>, getSchedule: unknown | (() => unknown) = schedule) {
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/sync/schedule' && init?.method !== 'POST') {
      return json({ data: typeof getSchedule === 'function' ? (getSchedule as () => unknown)() : getSchedule });
    }
    return handler(path, init);
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

describe('SyncScreen', () => {
  it('đổi sang giờ Việt Nam, qua ngày', () => {
    expect(formatVnDateTime('2026-12-07T18:05:00.000Z')).toBe('08/12/2026 01:05');
  });

  it('hiện lần gần nhất và lỗi của lượt gần nhất, không dựng bảng', async () => {
    stub(() => json({ data: { status: 'failed', lastSyncAt: log.startedAt, newAdded: 2, logs: [log] } }));
    render(<SyncScreen />);
    expect(await screen.findByText('Lần gần nhất: 08/12/2026 01:05')).toBeTruthy();
    expect(await screen.findByText('Dòng 4 thiếu tiêu đề')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('đọc status 503 SYNC_NOT_CONFIGURED thì báo chưa cấu hình', async () => {
    stub(() => json({ error: { code: 'SYNC_NOT_CONFIGURED', message: 'x' } }, 503));
    render(<SyncScreen />);
    expect(await screen.findByText('Chưa cấu hình Google Sheet')).toBeTruthy();
  });

  it('rỗng và lỗi tải', async () => {
    stub(() => json({ data: idle }));
    render(<SyncScreen />);
    expect(await screen.findByText('Chưa đồng bộ lần nào')).toBeTruthy();
    expect(screen.getByText('Số mới: 0')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    cleanup();
    vi.unstubAllGlobals();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) =>
        path === '/api/sync/schedule' ? json({ data: schedule }) : json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500),
      ),
    );
    render(<SyncScreen />);
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });

  it('không còn nút đồng bộ và không gọi POST /api/sync', async () => {
    const fetcher = stub(() => json({ data: idle }));
    render(
      <>
        <SyncStatus pathname="/sync" />
        <SyncScreen />
      </>,
    );
    expect((await screen.findAllByText('Chưa đồng bộ lần nào')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Đồng bộ ngay' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cập nhật ngay' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Đang đồng bộ…' })).toBeNull();
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
  });

  it('lịch tự động hiển thị từ GET', async () => {
    stub(() => json({ data: idle }));
    render(<SyncScreen />);
    expect(await screen.findByText('Lịch tự động')).toBeTruthy();
    expect(screen.getByText('06:00, 12:00')).toBeTruthy();
    expect(screen.getByText('0 23,5 * * *')).toBeTruthy();
    const first = await screen.findByLabelText<HTMLInputElement>('Mốc giờ 1');
    expect(first.value).toBe('06:00');
  });

  it('lưu lịch: POST đúng body, báo thành công và đọc lại lịch', async () => {
    let current: Record<string, unknown> = { ...schedule };
    const fetcher = stub(
      (path) => {
        if (path === '/api/sync/schedule') {
          current = { ...schedule, times: ['07:30', '12:30'], cron: '30 0,5 * * *' };
          return json({ data: current });
        }
        return json({ data: idle });
      },
      () => current,
    );
    render(<SyncScreen />);
    fireEvent.change(await screen.findByLabelText('Mốc giờ 1'), { target: { value: '07:30' } });
    fireEvent.change(screen.getByLabelText('Mốc giờ 2'), { target: { value: '12:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    expect((await screen.findByRole('status')).textContent).toBe('Đã lưu lịch tự động.');
    const post = fetcher.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(post?.[0]).toBe('/api/sync/schedule');
    expect(post?.[1]?.body).toBe(JSON.stringify({ times: ['07:30', '12:30'] }));
    expect(await screen.findByText('07:30, 12:30')).toBeTruthy();
  });

  it('400 khi lưu: hiện lý do nguyên văn', async () => {
    stub((path) =>
      path === '/api/sync/schedule'
        ? json({ error: { code: 'VALIDATION_ERROR', message: 'Các mốc giờ phải cùng phút.' } }, 400)
        : json({ data: idle }),
    );
    render(<SyncScreen />);
    // Chờ input prefill từ GET rồi mới bấm (nút Lưu khoá khi chưa có mốc nào).
    await screen.findByLabelText('Mốc giờ 1');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Các mốc giờ phải cùng phút.');
  });

  it('503 khi lưu: hiện lý do nguyên văn', async () => {
    stub((path) =>
      path === '/api/sync/schedule'
        ? json(
            {
              error: {
                code: 'SYNC_SCHEDULE_FORBIDDEN_DB',
                message: 'Không thể sửa lịch cron: thiếu quyền trên schema cron hoặc thiếu DATABASE_URL_SESSION.',
              },
            },
            503,
          )
        : json({ data: idle }),
    );
    render(<SyncScreen />);
    await screen.findByLabelText('Mốc giờ 1');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không thể sửa lịch cron: thiếu quyền trên schema cron hoặc thiếu DATABASE_URL_SESSION.',
    );
  });

  it('Header có "Tin tức lỗi"; chỉ lỗi lượt gần nhất hiện, lượt cũ không hiện', async () => {
    const news = { status: 'failed', totalRows: 0, importedRows: 0, errorMessage: 'Thiếu cột Tiêu đề' };
    const withNews = { ...log, id: '2', news };
    const legacy = { ...log, id: '1', errorMessage: 'Dòng 9 sai', news: null };
    stub(() => json({ data: { status: 'failed', lastSyncAt: log.startedAt, newAdded: 2, logs: [withNews, legacy] } }));
    render(
      <>
        <SyncStatus pathname="/sync" />
        <SyncScreen />
      </>,
    );
    expect(await screen.findByText('Tin tức lỗi')).toBeTruthy();
    expect(screen.getByText('Tin tức: Thiếu cột Tiêu đề')).toBeTruthy();
    expect(screen.queryByText('Dòng 9 sai')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
