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

  it.each([
    { variant: 'heart', labels: ['Thích'] },
    { variant: 'mini', labels: ['Danh sách rút gọn', 'Đã đọc'] },
    { variant: 'square', labels: ['Thích', 'Danh sách rút gọn', 'Đã đọc'] },
    { variant: 'text', labels: ['Đã trong danh sách'] },
  ] as const)('variant $variant hiện đúng tập nút của nó', async ({ variant, labels }) => {
    render(<PicksProvider><PickButtons solution={solution} variant={variant} /></PicksProvider>);
    const buttons = await screen.findAllByRole('button');
    expect(buttons).toHaveLength(labels.length);
    // `text` không aria-label để tên nút đúng chữ hiển thị (label-in-name); ba biến thể còn lại giữ aria-label (CR-057).
    expect(buttons.map((button) => button.getAttribute('aria-label')))
      .toEqual(variant === 'text' ? labels.map(() => null) : labels.map((label) => `${label}: Giải pháp A`));
    if (variant === 'text') expect(buttons[0].textContent).toBe('Đã trong danh sách');
  });

  it('variant text đổi nhãn theo trạng thái, tên nút luôn là chữ đang thấy', async () => {
    const unread = { ...solution, isShortlisted: false };
    const { rerender } = render(<PicksProvider><PickButtons solution={unread} variant="text" /></PicksProvider>);
    const before = await screen.findByRole('button', { name: 'Thêm vào danh sách' });
    expect(before.getAttribute('aria-label')).toBeNull();
    expect(before.textContent).toBe('Thêm vào danh sách');

    rerender(<PicksProvider><PickButtons solution={solution} variant="text" /></PicksProvider>);
    expect((await screen.findByRole('button', { name: 'Đã trong danh sách' })).textContent).toBe('Đã trong danh sách');
  });

  it('variant text với bộ nhãn save hiện Lưu lại / Đã lưu, giữ icon bookmark của Shortlist', async () => {
    const { rerender } = render(<PicksProvider><PickButtons solution={{ ...solution, isShortlisted: false }} variant="text" textLabels="save" /></PicksProvider>);
    expect((await screen.findByRole('button', { name: 'Lưu lại' })).textContent).toBe('Lưu lại');

    rerender(<PicksProvider><PickButtons solution={solution} variant="text" textLabels="save" /></PicksProvider>);
    const saved = await screen.findByRole('button', { name: 'Đã lưu' });
    expect(saved.textContent).toBe('Đã lưu');
    // Chữ đã nói trạng thái nên không kèm aria-pressed.
    expect(saved.getAttribute('aria-pressed')).toBeNull();
  });

  it('variant text với kind khác Shortlist hiện tên của chính nó, không hiện nhãn danh sách', async () => {
    render(<PicksProvider><PickButtons solution={solution} variant="text" buttons={['like', 'read']} /></PicksProvider>);
    expect((await screen.findByRole('button', { name: 'Thích', pressed: true })).textContent).toBe('Thích');
    expect(screen.getByRole('button', { name: 'Đã đọc', pressed: false }).textContent).toBe('Đã đọc');
    expect(screen.queryByText('Thêm vào danh sách')).toBeNull();
  });

  it('prop buttons chọn tập nút thay vì tập mặc định của biến thể', async () => {
    render(<PicksProvider><PickButtons solution={solution} variant="square" buttons={['like']} /></PicksProvider>);
    expect(await screen.findByRole('button', { name: `Thích: Giải pháp A` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: `Danh sách rút gọn: Giải pháp A` })).toBeNull();
    expect(screen.queryByRole('button', { name: `Đã đọc: Giải pháp A` })).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
