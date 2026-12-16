import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { PickButtons } from './pick-buttons';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [], pagination: { total: 0 } }))));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const solution = { ...mockSolutions[0], title: 'Giải pháp A', isShortlisted: true, isLiked: true };

describe('PickButtons', () => {
  it('lấy trạng thái từ bài ngoài danh sách 100 mục tải cho số đếm', async () => {
    render(<PicksProvider><PickButtons solution={solution} showLabel /></PicksProvider>);
    const shortlist = await screen.findByRole('button', { name: 'Danh sách rút gọn: Giải pháp A', pressed: true });
    expect(shortlist.className).toContain('min-h-11');
    expect(shortlist.className).toContain('min-w-11');
    expect(screen.getByRole('button', { name: 'Thích: Giải pháp A', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Đã đọc: Giải pháp A', pressed: false })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it('Đã đọc bị vô hiệu khi Shortlist của bài đang chờ lưu, không gửi is_read:false (CR-061)', () => {
    const fetcher = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(() => new Promise<Response>(() => {}));
    vi.stubGlobal('fetch', fetcher);
    const unread = { ...mockSolutions[0], title: 'Giải pháp A', isShortlisted: false, isLiked: false, isRead: false };
    render(<PicksProvider><PickButtons solution={unread} showLabel /></PicksProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Danh sách rút gọn: Giải pháp A' }));
    const read = screen.getByRole('button', { name: 'Đã đọc: Giải pháp A' });
    expect(read.getAttribute('aria-disabled')).toBe('true');

    fireEvent.click(read);
    const bodies = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body ?? 'null')) as { is_read?: boolean } | null);
    expect(bodies.some((body) => body?.is_read === false)).toBe(false);
  });
});
