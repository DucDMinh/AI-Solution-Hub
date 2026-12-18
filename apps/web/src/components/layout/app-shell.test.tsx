import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useResource } from '@/lib/use-resource';
import { LibraryToolbar } from '@/components/library/library-toolbar';
import { AppShell } from './app-shell';
import { SyncSummary } from './topbar';

const url = vi.hoisted(() => ({ search: '', path: '/', push: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => url.path, useRouter: () => ({ push: url.push }), useSearchParams: () => new URLSearchParams(url.search) }));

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
  url.push.mockClear();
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
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('href')).toBe('/solutions');
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('link', { name: 'Bỏ qua điều hướng' }).getAttribute('href')).toBe('#main');
    expect(screen.getByRole('main').id).toBe('main');
  });

  it('nav không còn mục Sao lưu & khôi phục (CR-019)', () => {
    render(<AppShell>x</AppShell>);
    expect(screen.queryByText('Sao lưu & khôi phục')).toBeNull();
    expect(screen.queryAllByText('So sánh')).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Nhật ký đồng bộ' }).getAttribute('href')).toBe('/sync');
  });

  it('?shortlisted=true tô Shortlist, không tô Thư viện', () => {
    url.path = '/solutions';
    url.search = 'shortlisted=true';
    render(<AppShell>x</AppShell>);
    expect(screen.getByRole('link', { name: 'Danh sách rút gọn' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('link', { name: 'Nhật ký đồng bộ' }).getAttribute('href')).toBe('/sync');
  });

  it('?liked=1 tô Đã thích, hiện số đếm và có trong drawer', () => {
    url.path = '/solutions';
    url.search = 'liked=1';
    render(<AppShell counts={{ liked: 143 }}>x</AppShell>);
    const liked = screen.getByRole('link', { name: /^Đã thích/ });
    expect(liked.getAttribute('href')).toBe('/solutions?liked=1');
    expect(liked.getAttribute('aria-current')).toBe('page');
    expect(liked.textContent).toContain('143');
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mở điều hướng' }));
    expect(within(screen.getByRole('dialog')).getByRole('link', { name: /^Đã thích/ })).toBeTruthy();
  });

  it('mục Đã đọc hiện số lượng và được chọn khi mở bộ lọc read', () => {
    url.path = '/solutions';
    url.search = 'read=1';
    render(<AppShell counts={{ read: 7 }}>x</AppShell>);
    const read = screen.getByRole('link', { name: /^Đã đọc/ });
    expect(read.getAttribute('href')).toBe('/solutions?read=1');
    expect(read.getAttribute('aria-current')).toBe('page');
    expect(read.textContent).toContain('7');
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBeNull();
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

  it('topbar ở /news có một ô tìm kiếm và Enter chuyển sang Thư viện', () => {
    vi.useFakeTimers();
    url.path = '/news';
    render(<AppShell>x</AppShell>);
    const banner = within(screen.getByRole('banner'));
    expect(banner.queryByText('Tin tức')).toBeNull();
    const input = banner.getByRole('searchbox');
    expect(screen.getAllByRole('searchbox')).toEqual([input]);
    fireEvent.change(input, { target: { value: 'camera & AI' } });
    act(() => vi.advanceTimersByTime(300));
    expect(url.push).not.toHaveBeenCalled();
    fireEvent.submit(input.closest('form')!);
    expect(url.push).toHaveBeenCalledTimes(1);
    const destination = new URL(url.push.mock.calls[0][0], 'http://localhost');
    expect(destination.pathname).toBe('/solutions');
    expect(destination.searchParams.get('search')).toBe('camera & AI');
  });

  it.each(['/', '/solutions'])('ở %s chuyển ô tìm của Thư viện lên topbar, giữ một ô và dùng callback hiện có', (path) => {
    url.path = path;
    const onSearch = vi.fn();
    render(
      <AppShell>
        <LibraryToolbar search="Huế" onSearch={onSearch} />
      </AppShell>,
    );
    const input = within(screen.getByRole('banner')).getByRole('searchbox');
    expect(screen.getAllByRole('searchbox')).toEqual([input]);
    expect((input as HTMLInputElement).value).toBe('Huế');
    fireEvent.change(input, { target: { value: 'camera' } });
    fireEvent.submit(input.closest('form')!);
    expect(onSearch).toHaveBeenCalledWith('camera');
    expect(url.push).not.toHaveBeenCalled();
  });

  it('phím / và Ctrl+K focus ô tìm, / không chặn khi đang gõ', () => {
    url.path = '/analytics';
    render(<AppShell><textarea aria-label="Ghi chú" /></AppShell>);
    const input = within(screen.getByRole('banner')).getByRole('searchbox');
    const note = screen.getByRole('textbox', { name: 'Ghi chú' });
    expect(fireEvent.keyDown(document.body, { key: '/', cancelable: true })).toBe(false);
    expect(document.activeElement).toBe(input);
    note.focus();
    expect(fireEvent.keyDown(note, { key: '/', cancelable: true })).toBe(true);
    expect(document.activeElement).toBe(note);
    expect(fireEvent.keyDown(note, { key: 'k', ctrlKey: true, cancelable: true })).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  it('phím bắn thẳng lên window/document (không có phần tử đích) không ném lỗi và Ctrl+K vẫn focus ô tìm', () => {
    url.path = '/analytics';
    render(<AppShell>x</AppShell>);
    const input = within(screen.getByRole('banner')).getByRole('searchbox');
    expect(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', cancelable: true }))).not.toThrow();
    expect(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))).not.toThrow();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true }));
    expect(document.activeElement).toBe(input);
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

  it('sync summary có chữ Tin tức lỗi ngoài trạng thái đồng bộ', () => {
    render(<SyncSummary state="ok" newsFailed />);
    expect(screen.getByText('Đã đồng bộ')).toBeTruthy();
    expect(screen.getByText('Tin tức lỗi')).toBeTruthy();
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

/** `server.status` đổi được giữa test; mọi GET trạng thái đều trả `server.status`. */
function stubSync(initial: ReturnType<typeof statusOf>) {
  const server = { status: initial };
  const fetcher = vi.fn(async () => json({ data: server.status }));
  vi.stubGlobal('fetch', fetcher);
  return { server, fetcher };
}

/** Đứng thay một màn danh sách: số lần tải tăng khi dữ liệu được làm mới. */
function Listing() {
  const loads = React.useRef(0);
  const list = useResource('listing', async () => ++loads.current);
  return <p>Danh sách lần {list.status === 'ready' ? list.data : 0}</p>;
}

describe('AppShell: thông tin đồng bộ trên Header', () => {
  it('hiện giờ Việt Nam, số mới và trạng thái bằng chữ', async () => {
    stubSync(statusOf(run(1)));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Đã đồng bộ')).toBeTruthy();
    expect(screen.getByText('08/12/2026 01:05')).toBeTruthy();
    const newCount = screen.getByText('2 mới');
    expect(newCount.classList.contains('sr-only')).toBe(true);
    expect(newCount.classList.contains('min-[1180px]:not-sr-only')).toBe(true);
  });

  it('lượt gần nhất thất bại', async () => {
    stubSync(statusOf(run(1, { status: 'failed', newAdded: 0 })));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Đồng bộ thất bại')).toBeTruthy();
    expect(screen.getByText('08/12/2026 01:05')).toBeTruthy();
    expect(screen.getByText('0 mới')).toBeTruthy();
  });

  it('đang chạy: không ghép giờ lượt trước với số của lượt đang chạy', async () => {
    stubSync(statusOf(run(2, { status: 'running', finishedAt: null, newAdded: 0 }), run(1)));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Đang đồng bộ')).toBeTruthy();
    expect(screen.queryByText('08/12/2026 01:05')).toBeNull();
    expect(screen.queryByText(/\d+ mới/)).toBeNull();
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

  it('tóm tắt là nội dung tĩnh: không còn dialog lịch sử, không bảng log', async () => {
    const logs = Array.from({ length: 10 }, (_, index) => run(10 - index, index === 1 ? { status: 'failed', errorMessage: 'Dòng 4 thiếu tiêu đề' } : {}));
    stubSync(statusOf(...logs));
    render(<AppShell>x</AppShell>);
    await screen.findByText('Đã đồng bộ');
    expect(screen.getByText('08/12/2026 01:05')).toBeTruthy();
    expect(screen.getByText('2 mới')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Lịch sử đồng bộ' })).toBeNull();
    expect(screen.queryByRole('button', { name: /lịch sử đồng bộ/ })).toBeNull();
  });

  it('đang chạy thì hỏi lại định kỳ; xong thì làm mới dữ liệu rồi chuyển sang poll thưa', async () => {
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

    // Hết lượt: bỏ vòng 5s, chuyển sang vòng poll thưa 60s (tab đang thấy được).
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
    const calls = fetcher.mock.calls.length;
    await act(async () => vi.advanceTimersByTime(15000));
    expect(fetcher).toHaveBeenCalledTimes(calls);
    // Đúng 60s hỏi lại lần nữa; dữ liệu không đổi nên danh sách không nạp lại.
    await act(async () => vi.advanceTimersByTime(45000));
    expect(fetcher).toHaveBeenCalledTimes(calls + 1);
  });

  it('tab ẩn không poll; tab thấy lại thì đọc ngay, vẫn poll thưa 60 giây', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { fetcher } = stubSync(statusOf(run(1)));
    const originalHidden = Object.getOwnPropertyDescriptor(document, 'hidden') ?? null;
    let hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    try {
      render(<AppShell>x</AppShell>);
      await screen.findByText('Đã đồng bộ');
      await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));

      // Tab ẩn: vòng 60s vẫn tồn tại nhưng không hỏi lại.
      hidden = true;
      await act(async () => vi.advanceTimersByTime(60_000));
      expect(fetcher).toHaveBeenCalledTimes(1);

      // Tab thấy lại: đọc ngay bằng visibilitychange rồi bằng focus.
      hidden = false;
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(fetcher).toHaveBeenCalledTimes(2);
      act(() => window.dispatchEvent(new Event('focus')));
      expect(fetcher).toHaveBeenCalledTimes(3);

      // Vẫn poll thưa khi tab thấy được.
      await act(async () => vi.advanceTimersByTime(60_000));
      expect(fetcher).toHaveBeenCalledTimes(4);
    } finally {
      if (originalHidden) Object.defineProperty(document, 'hidden', originalHidden);
      else Reflect.deleteProperty(document, 'hidden');
    }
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
