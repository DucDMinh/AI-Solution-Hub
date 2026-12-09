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

  it('hiện lần gần nhất và nhật ký; 503 báo chưa cấu hình', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path === '/api/sync') return json({ error: { code: 'SYNC_NOT_CONFIGURED', message: 'x' } }, 503);
      return json({ data: { status: 'failed', lastSyncAt: log.startedAt, newAdded: 2, logs: [log] } });
    }));
    render(<SyncScreen />);
    expect(await screen.findByText('Lần gần nhất: 08/12/2026 01:05')).toBeTruthy();
    expect(screen.getByText('Dòng 4 thiếu tiêu đề')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect(await screen.findByText('Chưa cấu hình Google Sheet')).toBeTruthy();
  });

  it('rỗng và lỗi tải', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ data: { status: 'idle', lastSyncAt: null, newAdded: 0, logs: [] } })));
    render(<SyncScreen />);
    expect(await screen.findByText('Chưa có lượt đồng bộ nào.')).toBeTruthy();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)));
    render(<SyncScreen />);
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });

  it('Đồng bộ ngay làm mới cả Header, không dựng lại bảng', async () => {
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
    const table = await screen.findByRole('table');
    expect(await screen.findByText('2 mới')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ ngay' }));
    expect(await screen.findByText('8 mới')).toBeTruthy();
    expect(await screen.findByText('Lần gần nhất: 08/12/2026 09:30')).toBeTruthy();
    expect(screen.getByRole('table')).toBe(table);
  });
});
