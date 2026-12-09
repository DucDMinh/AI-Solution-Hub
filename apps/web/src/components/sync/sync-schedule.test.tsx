import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SyncSchedule } from './sync-schedule';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const schedule = { times: ['06:00', '12:00'], cron: '0 23,5 * * *', jobExists: true, readable: true, editable: true };

/** GET lịch lấy `getSchedule` (hàm thì gọi để lấy bản mới sau khi lưu); POST lịch và path khác do `post`/404. */
function stub(getSchedule: unknown | (() => unknown) = schedule, post?: () => Response) {
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    if (path !== '/api/sync/schedule') return json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
    if (init?.method === 'POST') return post ? post() : json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500);
    return json({ data: typeof getSchedule === 'function' ? (getSchedule as () => unknown)() : getSchedule });
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

// Input prefill do effect set sau lần render đầu; chờ nó rồi mới thao tác.
const inputAt = (index: number) => screen.findByLabelText<HTMLInputElement>(`Mốc giờ ${index}`);
const saveButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Lưu' });
const addButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Thêm mốc' });

describe('SyncSchedule', () => {
  it('hiện giờ Việt Nam + cron từ GET và prefill 1–3 input', async () => {
    stub();
    render(<SyncSchedule />);
    expect(await screen.findByText('Lịch tự động')).toBeTruthy();
    expect(screen.getByText('06:00, 12:00')).toBeTruthy();
    expect(screen.getByText('0 23,5 * * *')).toBeTruthy();
    expect((await inputAt(1)).value).toBe('06:00');
    expect((await inputAt(2)).value).toBe('12:00');
    expect(screen.queryByLabelText('Mốc giờ 3')).toBeNull();

    fireEvent.click(addButton());
    expect(await screen.findByLabelText('Mốc giờ 3')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Thêm mốc' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bớt mốc' }));
    expect(screen.queryByLabelText('Mốc giờ 3')).toBeNull();
  });

  it('editable=false: input và nút Lưu bị khoá, có chú thích', async () => {
    stub({ ...schedule, editable: false, times: [] });
    render(<SyncSchedule />);
    expect(await screen.findByText(/không sửa được từ đây/)).toBeTruthy();
    expect((await inputAt(1)).disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);
    expect(addButton().disabled).toBe(true);
  });

  it('readable=false: nêu rõ chưa đọc được và khoá toàn khối', async () => {
    stub({ times: [], cron: null, jobExists: false, readable: false, editable: false });
    render(<SyncSchedule />);
    expect(await screen.findByText(/Không đọc được lịch tự động/)).toBeTruthy();
    expect((await inputAt(1)).disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);
  });

  it('lưu thành công: POST đúng body, báo thành công và đọc lại lịch', async () => {
    let current: Record<string, unknown> = { ...schedule };
    const fetcher = stub(
      () => current,
      () => {
        current = { ...schedule, times: ['07:30', '12:30'], cron: '30 0,5 * * *' };
        return json({ data: current });
      },
    );
    render(<SyncSchedule />);
    fireEvent.change(await inputAt(1), { target: { value: '07:30' } });
    fireEvent.change(await inputAt(2), { target: { value: '12:30' } });
    fireEvent.click(saveButton());

    expect((await screen.findByRole('status')).textContent).toBe('Đã lưu lịch tự động.');
    const post = fetcher.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(post?.[0]).toBe('/api/sync/schedule');
    expect(post?.[1]?.body).toBe(JSON.stringify({ times: ['07:30', '12:30'] }));
    // Lịch hiển thị sau đó là phản hồi đọc lại từ GET.
    expect(await screen.findByText('07:30, 12:30')).toBeTruthy();
  });

  it.each([
    ['400', 400, 'VALIDATION_ERROR', 'Các mốc giờ phải cùng phút.'],
    ['409', 409, 'SYNC_SCHEDULE_MISSING', 'Chưa có job cron "sheet-sync-3x" để sửa lịch.'],
    ['503', 503, 'SYNC_SCHEDULE_FORBIDDEN_DB', 'Không thể sửa lịch cron: thiếu quyền trên schema cron hoặc thiếu DATABASE_URL_SESSION.'],
  ] as const)('%s hiện lý do nguyên văn từ server và không khoá nút', async (_label, status, code, message) => {
    stub(schedule, () => json({ error: { code, message } }, status));
    render(<SyncSchedule />);
    // Chờ input prefill rồi mới bấm (nút Lưu khoá khi chưa có mốc nào).
    await inputAt(1);
    fireEvent.click(saveButton());
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(saveButton().disabled).toBe(false);
  });

  it('GET lỗi thì báo rõ và thử lại được', async () => {
    let fail = true;
    const fetcher = vi.fn(async (path: string) => {
      if (path !== '/api/sync/schedule') return json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
      return fail
        ? json({ error: { code: 'SYNC_SCHEDULE_FORBIDDEN_DB', message: 'Không thể đọc lịch cron: thiếu quyền trên schema cron.' } }, 503)
        : json({ data: schedule });
    });
    vi.stubGlobal('fetch', fetcher);
    render(<SyncSchedule />);
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    expect(screen.getByText('Không thể đọc lịch cron: thiếu quyền trên schema cron.')).toBeTruthy();
    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByText('06:00, 12:00')).toBeTruthy();
    expect((await inputAt(1)).value).toBe('06:00');
  });
});
