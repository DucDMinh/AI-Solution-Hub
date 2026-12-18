import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { FullViewProvider, shellPathFor, useFullView } from './full-view-context';
import { SlotFullView } from './full-view-panel';

// Phủ trường theo tab, nhãn lưu trữ, ẩn dữ liệu rỗng, bàn phím, focus và hỏi xác nhận của bảng xem đầy đủ (R-55).
const routerMock = vi.hoisted(() => ({ back: vi.fn(), replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => routerMock,
  usePathname: () => '/solutions/s1',
  useSearchParams: () => new URLSearchParams(),
}));

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { value() { this.setAttribute('open', ''); }, configurable: true });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { value() { this.removeAttribute('open'); }, configurable: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

function open(solution: unknown, respond?: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    if (path.includes('/api/tags') || path.includes('shortlisted=true')) return json({ data: [] });
    return respond ? respond() : json({ data: solution, previousId: null, nextId: null });
  }));
  return render(
    <PicksProvider><FullViewProvider><SlotFullView id="s1" query="" /></FullViewProvider></PicksProvider>,
  );
}

const full = {
  ...mockSolutions[0],
  isArchived: true,
  summary: 'Tóm tắt riêng',
  reason: 'Lý do riêng',
  impact: 'Tác động riêng',
  metrics: 'Chỉ số A|Chỉ số B',
  operationDetails: 'Cách vận hành riêng',
  hardware: 'Thiết bị riêng',
  software: 'Phần mềm riêng',
  internalNote: 'Ghi chú riêng',
  scaleTier: 'medium' as const,
  videoUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
  sources: 'Nguồn một::https://example.com/one',
};
const PANELS = ['Tổng quan', 'Tính năng', 'Nguồn', 'Đánh giá'];
const panel = (name: RegExp) => screen.getAllByRole('tabpanel', { hidden: true })[PANELS.findIndex((label) => name.test(label))];

describe('bảng xem đầy đủ: trường theo tab và dữ liệu rỗng (R-55)', () => {
  it('mỗi trường nằm đúng tab; nhãn "Thiếu khỏi Sheet" cho bài lưu trữ', async () => {
    open(full);
    await screen.findAllByText('Tóm tắt riêng');
    expect(screen.getByText('Thiếu khỏi Sheet')).toBeTruthy();
    expect(within(panel(/Tổng quan/)).getByText('Lý do riêng')).toBeTruthy();
    expect(within(panel(/Tổng quan/)).getByText('Tác động riêng')).toBeTruthy();
    expect(within(panel(/Tổng quan/)).getByText('Chỉ số A')).toBeTruthy();
    expect(within(panel(/Tính năng/)).getByText('Cách vận hành riêng')).toBeTruthy();
    expect(within(panel(/Tính năng/)).getByText('Thiết bị riêng')).toBeTruthy();
    expect(within(panel(/Tính năng/)).getByText('Phần mềm riêng')).toBeTruthy();
    expect(within(panel(/Nguồn/)).getByText('Nguồn một')).toBeTruthy();
    expect(within(panel(/Nguồn/)).getByTitle('Video 1')).toBeTruthy();
    expect((within(panel(/Đánh giá/)).getByLabelText(/Ghi chú nội bộ/) as HTMLTextAreaElement).value).toBe('Ghi chú riêng');
  });

  it('khối "Thông tin khác" có Nguồn, Công nghệ, Quy mô, Cập nhật lần cuối, Danh mục', async () => {
    open(full);
    const info = await screen.findByRole('region', { name: 'Thông tin khác' });
    for (const label of ['Nguồn', 'Công nghệ', 'Quy mô', 'Cập nhật lần cuối', 'Danh mục']) {
      expect(within(info).getByText(label, { selector: 'dt' })).toBeTruthy();
    }
    expect(within(info).getByText('Vừa')).toBeTruthy();
  });

  it('dữ liệu rỗng thì ẩn; giữ câu thay thế phần cứng và nguồn', async () => {
    open({ ...full, isArchived: false, summary: '', domain: '', scaleTier: null, reason: '', impact: '', metrics: '', software: '', hardware: '', sources: '', videoUrl: '' });
    await screen.findByRole('tablist');
    expect(screen.queryByText('Thiếu khỏi Sheet')?.outerHTML).toBeUndefined();
    expect(screen.queryByText('Phần mềm', { selector: 'h3' })?.outerHTML).toBeUndefined();
    expect(screen.queryByText('Quy mô', { selector: 'dt' })?.outerHTML).toBeUndefined();
    expect(screen.queryByText('Video')?.outerHTML).toBeUndefined();
    expect(within(panel(/Tính năng/)).getByText('Không yêu cầu')).toBeTruthy();
    expect(within(panel(/Nguồn/)).getByText('Chưa có nguồn.')).toBeTruthy();
    expect(screen.queryByText('Lĩnh vực')).toBeNull();
  });
});

describe('bảng xem đầy đủ: bàn phím, focus, trạng thái tải và hỏi xác nhận', () => {
  it('phím trái/phải đổi tab và vòng ở hai đầu', async () => {
    open(full);
    const first = await screen.findByRole('tab', { name: 'Tổng quan' });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Tính năng' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Tính năng' }), { key: 'ArrowLeft' });
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Tổng quan' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Đánh giá' }).getAttribute('aria-selected')).toBe('true');
  });

  it('khi mở, focus vào bảng', async () => {
    open(full);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(document.activeElement).toBe(dialog));
  });

  it('đang tải vẫn có nút Đóng và dialog có nhãn', async () => {
    open(full, () => new Promise<Response>(() => {}));
    const dialog = await screen.findByRole('dialog', { name: 'Chi tiết giải pháp' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it('lỗi khác 404 vẫn có nút Đóng', async () => {
    open(full, async () => new Response('{}', { status: 500 }));
    const dialog = await screen.findByRole('dialog', { name: 'Chi tiết giải pháp' });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Đóng' }));
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it('đánh giá chưa lưu: Esc và nền mờ cũng hỏi, hủy thì không đóng, đồng ý thì đóng', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    open(full);
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    fireEvent.change(screen.getByLabelText(/Ghi chú nội bộ/), { target: { value: 'nháp mới' } });
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('full-view-backdrop'));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(routerMock.back).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByTestId('full-view-backdrop'));
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it('đổi tab không làm mất nội dung đang nhập ở Đánh giá', async () => {
    open(full);
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    fireEvent.change(screen.getByLabelText(/Ghi chú nội bộ/), { target: { value: 'đang gõ' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Tổng quan' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Đánh giá' }));
    expect((screen.getByLabelText(/Ghi chú nội bộ/) as HTMLTextAreaElement).value).toBe('đang gõ');
  });
});

describe('shellPathFor: màn nằm sau lớp nền', () => {
  it('chi tiết lấy màn nền đã ghi (A), không có thì Thư viện (B); đường dẫn khác giữ nguyên', () => {
    expect(shellPathFor('/solutions/s1', '/')).toBe('/');
    expect(shellPathFor('/solutions/s1', null)).toBe('/solutions');
    expect(shellPathFor('/news', '/')).toBe('/news');
  });
});

function Probe() {
  return <output data-testid="quick-dismiss">{useFullView().quickDismiss}</output>;
}

describe('bấm ra ngoài bảng xem đầy đủ đóng cả xem nhanh phía sau', () => {
  function renderWithProbe() {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => (
      path.includes('/api/tags') || path.includes('shortlisted=true') ? json({ data: [] }) : json({ data: full, previousId: null, nextId: null })
    )));
    return render(
      <PicksProvider><FullViewProvider><Probe /><SlotFullView id="s1" query="" /></FullViewProvider></PicksProvider>,
    );
  }

  it('nền mờ báo xem nhanh đóng; X và Esc thì không', async () => {
    renderWithProbe();
    await screen.findByRole('tablist');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('quick-dismiss').textContent).toBe('0');
    fireEvent.click(screen.getByTestId('full-view-backdrop'));
    expect(screen.getByTestId('quick-dismiss').textContent).toBe('1');
  });

  it('click bắn thẳng lên document khi đánh giá chưa lưu không ném lỗi', async () => {
    renderWithProbe();
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    fireEvent.change(screen.getByLabelText(/Ghi chú nội bộ/), { target: { value: 'nháp' } });
    expect(() => document.dispatchEvent(new MouseEvent('click', { bubbles: true }))).not.toThrow();
  });

  it('từ chối bỏ đánh giá chưa lưu thì xem nhanh không bị đóng', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    renderWithProbe();
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    fireEvent.change(screen.getByLabelText(/Ghi chú nội bộ/), { target: { value: 'nháp' } });
    fireEvent.click(screen.getByTestId('full-view-backdrop'));
    expect(screen.getByTestId('quick-dismiss').textContent).toBe('0');
  });
});
