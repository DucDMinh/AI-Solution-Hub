import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useResource } from '@/lib/use-resource';
import { AppShell } from './app-shell';
import { SyncSummary } from './topbar';

const url = vi.hoisted(() => ({ search: '', path: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => url.path, useSearchParams: () => new URLSearchParams(url.search) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  url.search = '';
  url.path = '/';
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('AppShell', () => {
  it('topbar lấy trạng thái đồng bộ từ API', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { status: 'success' } }), { status: 200, headers: { 'content-type': 'application/json' } })));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Đã đồng bộ')).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('nav đánh dấu trang hiện tại, skip link tới #main', () => {
    render(<AppShell>nội dung</AppShell>);
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Bỏ qua điều hướng' }).getAttribute('href')).toBe('#main');
    expect(screen.getByRole('main').id).toBe('main');
  });

  it('?shortlisted=true tô Shortlist, không tô Thư viện', () => {
    url.search = 'shortlisted=true';
    render(<AppShell>x</AppShell>);
    expect(screen.getByRole('link', { name: 'Shortlist' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('link', { name: 'Nhật ký đồng bộ' }).getAttribute('href')).toBe('/sync');
  });

  it('mục Tin tức trỏ /news, đánh dấu khi ở /news, drawer cũng có', () => {
    render(<AppShell>x</AppShell>);
    expect(screen.getByRole('link', { name: 'Tin tức' }).getAttribute('href')).toBe('/news');
    expect(screen.getByRole('link', { name: 'Tin tức' }).getAttribute('aria-current')).toBeNull();
    cleanup();
    url.path = '/news';
    render(<AppShell>x</AppShell>);
    expect(screen.getByRole('link', { name: 'Tin tức' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mở điều hướng' }));
    const drawer = screen.getByRole('dialog', { name: 'Điều hướng' });
    expect(within(drawer).getByRole('link', { name: 'Tin tức' }).getAttribute('href')).toBe('/news');
  });

  it('tiêu đề Header ở /news là Tin tức', () => {
    url.path = '/news';
    render(<AppShell>x</AppShell>);
    expect(within(screen.getByRole('banner')).getByText('Tin tức')).toBeTruthy();
  });

  it('không còn link tài khoản / đăng nhập', () => {
    render(<AppShell>x</AppShell>);
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).not.toContain('/account');
    expect(hrefs).not.toContain('/login');
  });

  // CR-017 — bỏ hoàn toàn So sánh.
  it('không còn mục So sánh hay link /compare trong nav', () => {
    render(<AppShell>x</AppShell>);
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).not.toContain('/compare');
    expect(screen.queryByRole('link', { name: 'So sánh' })).toBeNull();
  });

  it('count > 0 mới hiện pill', () => {
    const { rerender } = render(<AppShell counts={{ shortlist: 0 }}>x</AppShell>);
    expect(screen.queryByText('mục đã chọn')).toBeNull();
    rerender(<AppShell counts={{ shortlist: 3 }}>x</AppShell>);
    expect(screen.getAllByText('mục đã chọn').length).toBeGreaterThan(0);
  });

  it('drawer: aria-expanded, Esc đóng và trả focus về nút menu', () => {
    render(<AppShell>x</AppShell>);
    const menu = screen.getByRole('button', { name: 'Mở điều hướng' });
    fireEvent.click(menu);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    const drawer = screen.getByRole('dialog', { name: 'Điều hướng' });
    expect(within(drawer).getByRole('link', { name: 'Thư viện giải pháp' })).toBeTruthy();
    fireEvent(drawer, new Event('cancel', { cancelable: true }));
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menu);
  });

  it('browser tự đóng drawer (chỉ có event close) → state đóng theo, body cuộn lại được', () => {
    render(<AppShell>x</AppShell>);
    const menu = screen.getByRole('button', { name: 'Mở điều hướng' });
    fireEvent.click(menu);
    const drawer = screen.getByRole('dialog', { name: 'Điều hướng' }) as HTMLDialogElement;
    act(() => {
      drawer.removeAttribute('open');
      drawer.dispatchEvent(new Event('close'));
    });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.body.style.overflow).toBe('');
  });

  it('click scrim đóng drawer', () => {
    render(<AppShell>x</AppShell>);
    fireEvent.click(screen.getByRole('button', { name: 'Mở điều hướng' }));
    fireEvent.click(screen.getByRole('dialog', { name: 'Điều hướng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['ok', 'Đã đồng bộ'],
    ['running', 'Đang đồng bộ'],
    ['fail', 'Đồng bộ thất bại'],
  ] as const)('sync summary %s luôn có text', (state, text) => {
    render(<SyncSummary state={state} />);
    expect(screen.getByText(text)).toBeTruthy();
  });
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const run = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  startedAt: '2026-12-07T18:04:00.000Z',
  finishedAt: '2026-12-07T18:05:00.000Z',
  status: 'success',
  totalRows: 30,
  newAdded: 2,
  updatedRows: 5,
  restoredRows: 1,
  errorMessage: null,
  ...extra,
});

const statusOf = (...logs: ReturnType<typeof run>[]) => ({
  status: logs[0]?.status ?? 'idle',
  lastSyncAt: logs.find((log) => log.finishedAt)?.finishedAt ?? null,
  newAdded: logs[0]?.newAdded ?? 0,
  logs,
});

/** `server.status` đổi được giữa test; `post` là phản hồi của POST /api/sync. */
function stubSync(initial: ReturnType<typeof statusOf>, post: () => Response | Promise<Response> = () => json({ data: run(9) })) {
  const server = { status: initial };
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => (init?.method === 'POST' ? post() : json({ data: server.status })));
  vi.stubGlobal('fetch', fetcher);
  return { server, fetcher };
}

/** Đứng thay một màn danh sách: số lần tải tăng khi dữ liệu được làm mới. */
function Listing() {
  const loads = React.useRef(0);
  const list = useResource('listing', async () => ++loads.current);
  return <p>Danh sách lần {list.status === 'ready' ? list.data : 0}</p>;
}

const trigger = () => screen.getByRole('button', { name: /xem lịch sử đồng bộ/ });
const updateButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Cập nhật ngay' });

describe('AppShell: thông tin đồng bộ trên Header', () => {
  it('hiện giờ Việt Nam, số mới và trạng thái bằng chữ', async () => {
    stubSync(statusOf(run(1)));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Đã đồng bộ')).toBeTruthy();
    expect(screen.getByText('08/12/2026 01:05')).toBeTruthy();
    expect(screen.getByText('2 mới')).toBeTruthy();
  });

  it('lượt gần nhất thất bại', async () => {
    stubSync(statusOf(run(1, { status: 'failed', newAdded: 0 })));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Đồng bộ thất bại')).toBeTruthy();
    expect(screen.getByText('08/12/2026 01:05')).toBeTruthy();
    expect(screen.getByText('0 mới')).toBeTruthy();
  });

  it('đang chạy: không ghép giờ lượt trước với số của lượt đang chạy, nút bị khoá', async () => {
    stubSync(statusOf(run(2, { status: 'running', finishedAt: null, newAdded: 0 }), run(1)));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Đang đồng bộ')).toBeTruthy();
    expect(screen.queryByText('08/12/2026 01:05')).toBeNull();
    expect(screen.queryByText(/\d+ mới/)).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Đang đồng bộ…' }).disabled).toBe(true);
  });

  it('chưa đồng bộ lần nào', async () => {
    stubSync(statusOf());
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Chưa đồng bộ lần nào')).toBeTruthy();
    expect(screen.queryByText(/\d+ mới/)).toBeNull();
  });

  it('không đọc được trạng thái thì nói rõ, không báo là chưa đồng bộ', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Không đọc được trạng thái đồng bộ')).toBeTruthy();
  });

  it('popup 10 lượt gần nhất, Escape đóng và trả focus', async () => {
    const logs = Array.from({ length: 10 }, (_, index) => run(10 - index, index === 1 ? { status: 'failed', errorMessage: 'Dòng 4 thiếu tiêu đề' } : {}));
    stubSync(statusOf(...logs));
    render(<AppShell>x</AppShell>);
    await screen.findByText('Đã đồng bộ');
    expect(screen.queryByRole('table')).toBeNull();

    trigger().focus();
    fireEvent.click(trigger());
    const dialog = screen.getByRole('dialog', { name: 'Lịch sử đồng bộ' });
    expect(within(dialog).getAllByRole('row')).toHaveLength(11);
    for (const column of ['Thời điểm', 'Mới', 'Cập nhật', 'Khôi phục', 'Trạng thái', 'Lỗi']) {
      expect(within(dialog).getByRole('columnheader', { name: column })).toBeTruthy();
    }
    expect(within(dialog).getByText('Dòng 4 thiếu tiêu đề')).toBeTruthy();

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(trigger());
  });

  it('Cập nhật ngay: khoá khi đang chạy, báo kết quả, làm mới Header và danh sách đang xem', async () => {
    let finish: (response: Response) => void = () => {};
    const { server, fetcher } = stubSync(statusOf(run(1)), () => new Promise<Response>((resolve) => { finish = resolve; }));
    render(<AppShell><Listing /></AppShell>);
    await screen.findByText('Đã đồng bộ');
    expect(await screen.findByText('Danh sách lần 1')).toBeTruthy();

    fireEvent.click(updateButton());
    const busy = screen.getByRole<HTMLButtonElement>('button', { name: 'Đang đồng bộ…' });
    expect(busy.disabled).toBe(true);
    fireEvent.click(busy);
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);

    server.status = statusOf(run(2, { finishedAt: '2026-12-08T02:30:00.000Z', newAdded: 7 }), run(1));
    await act(async () => finish(json({ data: run(2, { newAdded: 7 }) })));
    expect(await screen.findByText('Đồng bộ xong: 7 mới, 5 cập nhật, 1 khôi phục.')).toBeTruthy();
    expect(await screen.findByText('08/12/2026 09:30')).toBeTruthy();
    expect(screen.getByText('7 mới')).toBeTruthy();
    expect(await screen.findByText('Danh sách lần 2')).toBeTruthy();
    expect(updateButton().disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(screen.queryByText(/Đồng bộ xong/)).toBeNull();
  });

  it.each([
    ['lượt chạy thất bại', () => json({ data: run(2, { status: 'failed', errorMessage: 'Sheet sai cột' }) }), 'Đồng bộ thất bại: Sheet sai cột'],
    ['SYNC_RUNNING', () => json({ error: { code: 'SYNC_RUNNING', message: 'x' } }, 409), 'Đang có một lượt đồng bộ khác chạy.'],
    ['SYNC_NOT_CONFIGURED', () => json({ error: { code: 'SYNC_NOT_CONFIGURED', message: 'x' } }, 503), 'Chưa cấu hình Google Sheet'],
  ])('Cập nhật ngay: %s báo bằng chữ', async (_name, post, message) => {
    stubSync(statusOf(run(1)), post);
    render(<AppShell>x</AppShell>);
    await screen.findByText('Đã đồng bộ');
    fireEvent.click(updateButton());
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(updateButton().disabled).toBe(false);
  });

  it('đang chạy thì hỏi lại định kỳ; xong thì làm mới dữ liệu rồi thôi hỏi', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { server, fetcher } = stubSync(statusOf(run(2, { status: 'running', finishedAt: null }), run(1)));
    render(<AppShell><Listing /></AppShell>);
    await screen.findByText('Đang đồng bộ');
    // Interval đăng ký trong effect, có thể sau khi chữ đã lên DOM: chờ nó rồi mới tua giờ.
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));

    await act(async () => vi.advanceTimersByTime(5000));
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Danh sách lần 1')).toBeTruthy();

    server.status = statusOf(run(2));
    await act(async () => vi.advanceTimersByTime(5000));
    expect(await screen.findByText('Đã đồng bộ')).toBeTruthy();
    expect(await screen.findByText('Danh sách lần 2')).toBeTruthy();

    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(0));
    const calls = fetcher.mock.calls.length;
    await act(async () => vi.advanceTimersByTime(15000));
    expect(fetcher).toHaveBeenCalledTimes(calls);
  });

  it('đổi màn thì đọc lại trạng thái mà không nháy về đang tải', async () => {
    const { server } = stubSync(statusOf(run(1)));
    const { rerender } = render(<AppShell>x</AppShell>);
    await screen.findByText('Đã đồng bộ');
    server.status = statusOf(run(2, { newAdded: 9 }));
    url.path = '/analytics';
    rerender(<AppShell>x</AppShell>);
    expect(screen.getByText('Đã đồng bộ')).toBeTruthy();
    expect(await screen.findByText('9 mới')).toBeTruthy();
  });
});
