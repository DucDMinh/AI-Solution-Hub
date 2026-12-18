import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { PortfolioScreen } from './portfolio-screen';

const KEY = 'aih.portfolioPicks';
const NOTE = 'BÍ MẬT NỘI BỘ';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const solution = (id: string, over: Partial<SolutionDTO> = {}): SolutionDTO => ({
  ...mockSolutions[0],
  id,
  title: `Bài ${id}`,
  domain: 'tourism',
  feasibility: 'feasible',
  status: 'new',
  isArchived: false,
  internalNote: NOTE,
  ...over,
});
const alpha = solution('alpha');
const beta = solution('beta', { domain: 'fnb' });
const gamma = solution('gamma', { domain: 'fnb' });

function stubList(data: SolutionDTO[]) {
  const fetchMock = vi.fn(async (path: string) =>
    path.startsWith('/api/tags') ? json({ data: [] }) : json({ data, pagination: { totalPages: 1 } }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function stubPrint() {
  const print = vi.fn();
  vi.stubGlobal('print', print);
  return print;
}

const renderScreen = () =>
  render(
    <ToastProvider>
      <PicksProvider>
        <PortfolioScreen />
      </PicksProvider>
    </ToastProvider>,
  );

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const checkbox = (item: SolutionDTO) => screen.queryByRole('checkbox', { name: new RegExp(item.title) }) as HTMLInputElement | null;
const stored = () => JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as unknown;
const preview = () => screen.getByRole('region', { name: 'Xem trước bản in' });
/** Giá trị một ô facts của bìa trong preview: dt label → dd kế bên. */
const fact = (label: string) => within(preview()).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;
const printedTitles = () => within(preview()).queryAllByRole('article').map((article) => within(article).getByRole('heading', { level: 3 }).textContent);
const ready = () => screen.findByRole('button', { name: 'Chọn tất cả' });

describe('PortfolioScreen: điều kiện chọn', () => {
  it('nhận bài status=archive, loại bài is_archived và bài chưa Khả thi', async () => {
    const old = solution('old', { status: 'archive', isRead: true });
    const gone = solution('gone', { isArchived: true });
    const pending = solution('pending', { feasibility: 'pending' });
    const fetch = stubList([alpha, old, gone, pending]);
    renderScreen();
    await ready();
    expect(checkbox(old)).toBeTruthy();
    expect(checkbox(alpha)).toBeTruthy();
    expect(checkbox(gone)).toBeNull();
    expect(checkbox(pending)).toBeNull();
    const listCalls = fetch.mock.calls.filter(([path]) => path.includes('feasibility=feasible'));
    expect(listCalls).toHaveLength(1);
    expect(new URL(listCalls[0]![0], 'http://localhost').searchParams.has('read')).toBe(false);
  });
});

describe('PortfolioScreen: lựa chọn nhớ trên trình duyệt', () => {
  it('hiện lại lựa chọn đã lưu đúng thứ tự và bỏ id không còn đủ điều kiện', async () => {
    window.localStorage.setItem(KEY, JSON.stringify(['beta', 'stale', 'alpha']));
    stubList([alpha, beta, solution('stale', { isArchived: true })]);
    renderScreen();
    await ready();
    expect(checkbox(alpha)?.checked).toBe(true);
    expect(checkbox(beta)?.checked).toBe(true);
    expect(printedTitles()).toEqual([beta.title, alpha.title]);
    await waitFor(() => expect(stored()).toEqual(['beta', 'alpha']));
  });

  it('tải thành công mà không còn bài đủ điều kiện thì bỏ hết lựa chọn', async () => {
    window.localStorage.setItem(KEY, JSON.stringify(['stale']));
    stubList([]);
    renderScreen();
    expect(await screen.findByRole('heading', { name: 'Chưa có giải pháp khả thi' })).toBeTruthy();
    await waitFor(() => expect(stored()).toEqual([]));
  });

  it('tải lỗi thì có Thử lại và không xoá lựa chọn', async () => {
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)));
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
    expect(stored()).toEqual(['alpha']);
  });

  it('đang tải danh sách thì chưa đụng tới lựa chọn', () => {
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    renderScreen();
    expect(screen.getByTestId('portfolio-skeleton')).toBeTruthy();
    expect(stored()).toEqual(['alpha']);
  });
});

describe('PortfolioScreen: in', () => {
  it('chưa chọn thì không có tài liệu và không in được', async () => {
    stubList([alpha]);
    renderScreen();
    await ready();
    expect(button('In / Lưu PDF').disabled).toBe(true);
    expect(within(preview()).queryByRole('heading', { name: alpha.title })).toBeNull();
    expect(screen.getByText('Chọn giải pháp để xem trước.')).toBeTruthy();
    fireEvent.click(button('Chọn tất cả'));
    expect(printedTitles()).toEqual([alpha.title]);
    fireEvent.click(button('Bỏ chọn tất cả'));
    expect(printedTitles()).toEqual([]);
    expect(button('In / Lưu PDF').disabled).toBe(true);
  });

  it('chọn preset, đổi thứ tự rồi in đúng thứ tự đó', async () => {
    const print = stubPrint();
    stubList([alpha, beta, gamma]);
    renderScreen();
    await ready();
    for (const name of ['Tất cả lĩnh vực', 'Du lịch & Khách sạn', 'F&B', 'Bảo tàng / Di sản / Đền chùa', 'Theo quy mô', 'Tùy chỉnh']) {
      expect(button(name)).toBeTruthy();
    }
    fireEvent.click(button('F&B'));
    fireEvent.click(button(`Chuyển "${gamma.title}" lên`));
    expect(printedTitles()).toEqual([gamma.title, beta.title]);
    fireEvent.click(button('In / Lưu PDF'));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(stored()).toEqual(['gamma', 'beta']);
  });

  it('ghi chú nội bộ tắt mỗi lần mở màn, không vào DOM khi tắt và không lưu cấu hình', async () => {
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    stubList([alpha]);
    const first = renderScreen();
    await ready();
    const notes = () => screen.getByRole('switch', { name: 'Ghi chú nội bộ' }) as HTMLInputElement;
    expect(notes().checked).toBe(false);
    expect(document.body.innerHTML).not.toContain(NOTE);
    fireEvent.click(notes());
    expect(within(preview()).getByText(NOTE)).toBeTruthy();
    fireEvent.click(notes());
    expect(document.body.innerHTML).not.toContain(NOTE);
    fireEvent.click(notes());
    first.unmount();
    renderScreen();
    await ready();
    expect(notes().checked).toBe(false);
    expect(document.body.innerHTML).not.toContain(NOTE);
    expect(Object.keys(window.localStorage)).toEqual([KEY]);
  });

  it('form cấu hình đổ vào tài liệu; tên để trống thì dùng tên mặc định', async () => {
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    stubList([alpha]);
    renderScreen();
    await ready();
    const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    type('Tên hồ sơ', 'Hồ sơ quý 4');
    type('Đơn vị / người lập', 'Phòng R&D');
    type('Lời mở đầu', 'Kính gửi ban giám đốc.');
    expect(within(preview()).getByRole('heading', { level: 2, name: 'Hồ sơ quý 4' })).toBeTruthy();
    expect(fact('Đơn vị / người lập')).toBe('Phòng R&D');
    expect(within(preview()).getByText('Kính gửi ban giám đốc.')).toBeTruthy();
    type('Tên hồ sơ', '   ');
    type('Đơn vị / người lập', '   ');
    expect(within(preview()).getByRole('heading', { level: 2, name: 'Hồ sơ giải pháp AI' })).toBeTruthy();
    expect(within(preview()).queryByText(/Đơn vị \/ người lập:/)).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Bảng tổng hợp' }));
    expect(within(preview()).queryByRole('table')).toBeNull();
  });

  it('ngày xuất là ngày bấm in, không phải ngày mở màn', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T03:00:00Z'));
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    stubList([alpha]);
    renderScreen();
    await ready();
    expect(fact('Ngày xuất')).toBe('01/12/2026');
    // Flush passive effect của commit trước: listener beforeprint gắn trong useEffect,
    // sync act không flush nó → dispatch sớm hơn sẽ mất event (flake CI).
    await act(async () => {});
    vi.setSystemTime(new Date('2026-12-09T03:00:00Z'));
    act(() => void window.dispatchEvent(new Event('beforeprint')));
    expect(fact('Ngày xuất')).toBe('09/12/2026');
  });

  it('preview bọc canvas A4: wrapper + bìa + mục lục + mỗi giải pháp một tờ', async () => {
    window.localStorage.setItem(KEY, JSON.stringify(['alpha', 'beta']));
    stubList([alpha, beta]);
    renderScreen();
    await ready();
    expect(preview().className).toContain('portfolio-preview');
    const sheets = preview().querySelectorAll('.portfolio-sheet');
    expect(sheets).toHaveLength(4); // bìa + mục lục + 2 giải pháp
    expect(preview().querySelectorAll('article.portfolio-sheet')).toHaveLength(2);
  });

  it('mọi khối đứng trước preview đều print:hidden', async () => {
    // Lề của khối không ẩn vẫn đẩy bìa (cao 296.8mm trên A4 297mm) sang trang 2; jsdom không đo layout nên kiểm tra cấu trúc.
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    stubList([alpha]);
    renderScreen();
    await ready();
    const earlier: Element[] = [];
    for (let el = preview().previousElementSibling; el; el = el.previousElementSibling) earlier.push(el);
    expect(earlier.length).toBeGreaterThan(0);
    for (const el of earlier) expect(el.className).toContain('print:hidden');
  });

  it('bật ảnh thì chờ ảnh tải xong hoặc lỗi rồi mới in', async () => {
    const print = stubPrint();
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    stubList([{ ...alpha, imageUrl: 'https://img.test/a.png|https://img.test/b.png' }]);
    renderScreen();
    await ready();
    const [loaded, broken] = within(preview()).getAllByRole('img');
    fireEvent.click(button('In / Lưu PDF'));
    expect(button('Đang chuẩn bị ảnh…').disabled).toBe(true);
    await act(async () => void fireEvent.load(loaded));
    expect(print).not.toHaveBeenCalled();
    await act(async () => void fireEvent.error(broken));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(button('In / Lưu PDF').disabled).toBe(false);
  });

  it('ảnh treo thì vẫn in sau thời gian chờ tối đa; rời màn thì không in', async () => {
    const print = stubPrint();
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    stubList([{ ...alpha, imageUrl: 'https://img.test/a.png' }]);
    const view = renderScreen();
    await ready();
    vi.useFakeTimers();
    fireEvent.click(button('In / Lưu PDF'));
    await act(() => vi.advanceTimersByTimeAsync(7_000));
    expect(print).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(print).toHaveBeenCalledOnce();
    fireEvent.click(button('In / Lưu PDF'));
    view.unmount();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(print).toHaveBeenCalledOnce();
  });
});

describe('PortfolioScreen: khung xem trước thu nhỏ tờ A4', () => {
  it('đặt --pf-scale theo bề rộng khung, không phóng to quá 1 và theo dõi khi khung đổi kích thước', async () => {
    let resize: () => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    window.localStorage.setItem(KEY, JSON.stringify(['alpha']));
    stubList([alpha]);
    renderScreen();
    await ready();
    const frame = preview();
    const fit = (width: number) => {
      Object.defineProperty(frame, 'clientWidth', { configurable: true, value: width });
      act(() => resize());
      return Number(frame.style.getPropertyValue('--pf-scale'));
    };
    // Tờ A4 210mm ≈ 793.7px: khung 500px phải thu về ≈ 0.63, khung 1000px giữ nguyên 1.
    expect(fit(500)).toBeCloseTo(500 / ((210 * 96) / 25.4), 3);
    expect(fit(1000)).toBe(1);
    expect(fit(0)).toBe(1);
  });
});
