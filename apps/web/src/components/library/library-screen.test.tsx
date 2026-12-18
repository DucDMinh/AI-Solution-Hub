import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { PicksProvider, ShortlistErrorNotice } from '@/components/layout/picks-provider';
import { DetailScreen } from '@/components/detail/detail-screen';
import { mockSolutions } from '@/lib/solutions-fixture';
import { FEASIBILITY, solutionTagSlugs, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { refreshResources } from '@/lib/use-resource';
import { LibraryScreen } from './library-screen';
import { openFilterRow } from './library-filter-row.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function stubApi(list: () => Response) {
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    if (path.startsWith('/api/tags')) return json({ data: [{ tags: [{}, {}] }] });
    if (path.includes('shortlisted=true')) return json({ data: [] });
    if (path === '/api/solutions?read=true&pageSize=1') return json({ data: [], pagination: { total: 0 } });
    // Tab Lưu trữ trống để các ca "rỗng" của tab Mới không gợi ý sang tab kia (CR-050).
    if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total: path.includes('status=archive') ? 0 : 8 } });
    return list();
  }));
}

const renderScreen = (search = '') => {
  if (search) url.search = new URLSearchParams({ search }).toString();
  return render(
    <PicksProvider>
      <ShortlistErrorNotice />
      <LibraryScreen />
    </PicksProvider>,
  );
};

/** Trả đúng `pageSize` bài cho một trang; request `pageSize=1` là đếm filter. `total` 60, mặc định 10 → 6 trang. */
function stubPaged(total: number, beforePage?: (pageSize: number) => Promise<void> | undefined) {
  const many = Array.from({ length: total }, (_, index) => ({
    ...mockSolutions[index % mockSolutions.length],
    id: `bulk-${index}`,
    title: `Giải pháp ${index}`,
  }));
  const fetchMock = vi.fn(async (path: string) => {
    if (path.startsWith('/api/tags')) return json({ data: [{ tags: [{}, {}] }] });
    if (path.includes('shortlisted=true')) return json({ data: [] });
    if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total } });
    const page = Number(/[?&]page=(\d+)/.exec(path)?.[1] ?? 1);
    const pageSize = Number(/[?&]pageSize=(\d+)/.exec(path)?.[1] ?? 10);
    await beforePage?.(pageSize);
    const start = (page - 1) * pageSize;
    return json({ data: many.slice(start, start + pageSize), pagination: { total, totalPages: Math.ceil(total / pageSize) } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Stub PATCH đánh giá với một bài. */
function stubShortlist(solution: SolutionDTO) {
  let stored = solution;
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.startsWith('/api/tags')) return json({ data: [] });
    if (path.endsWith('pageSize=100')) return json({ data: [] });
    if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total: 1 } });
    if (init?.method === 'PATCH') {
      const patch = JSON.parse(String(init.body)) as { is_shortlisted: boolean; feasibility?: SolutionDTO['feasibility']; is_read?: boolean };
      stored = { ...stored, isShortlisted: patch.is_shortlisted, feasibility: patch.feasibility ?? stored.feasibility, isRead: patch.is_read ?? stored.isRead };
      return json({ data: stored });
    }
    return json({ data: [stored], pagination: { total: 1 } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Mở một select filter của thanh bộ lọc rồi chọn một giá trị. */
async function selectFilter(group: string, option: string) {
  openFilterRow();
  fireEvent.click(screen.getByRole('combobox', { name: `Lọc theo ${group}` }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
}

/** URL giả lập trạng thái Back/link sidebar trước khi mount (không đụng mock `useSearchParams`). */
function openAt(search: string) {
  url.search = search;
  window.history.replaceState(null, '', `/?${search}`);
}

/** Số lần tải lại chính danh sách (`pageSize=10` mặc định) — loại stats (`pageSize=1`) và shortlist. */
const listCallsOf = (fetchMock: { mock: { calls: unknown[][] } }) =>
  fetchMock.mock.calls.filter(([path]) => {
    const url = String(path);
    return /pageSize=10(&|$)/.test(url) && !url.includes('shortlisted=true');
  }).length;

/** Thẻ (li) chứa nút Chi tiết của `title` — scope assert để không lẫn nhãn bộ lọc. */
const cardOf = async (title: string) => {
  const link = await screen.findByRole('link', { name: `Xem chi tiết: ${title}` });
  return within(link.closest('li')!);
};

describe('LibraryScreen', () => {
  it('loading 6 skeleton rồi render card, toggle aria-pressed', async () => {
    stubApi(() => json({ data: mockSolutions, pagination: { total: 8 } }));
    renderScreen();
    expect(screen.getAllByTestId('card-skeleton')).toHaveLength(6);
    expect(await screen.findAllByRole('link', { name: /^Xem chi tiết:/ })).toHaveLength(8);
    // Trên Trang chủ bật Shortlist làm thẻ rời ngay (CR-061/CR-057), nên kiểm nút Thích (không rời Trang chủ).
    const like = screen.getByRole('button', { name: `Thích: ${mockSolutions[0].title}` });
    expect(like.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(like);
    expect(like.getAttribute('aria-pressed')).toBe('true');
  });

  it('mặc định 10 bài/trang: trang 1 có 10 bài, không tải trang sau', async () => {
    const fetchMock = stubPaged(60);
    renderScreen();
    expect(await screen.findAllByRole('link', { name: /^Xem chi tiết:/ }, { timeout: 3000 })).toHaveLength(10);
    expect(screen.getByTestId('library-total').textContent).toBe('60');
    expect(fetchMock.mock.calls.some(([path]) => /page=1&pageSize=10(&|$)/.test(String(path)))).toBe(true);
    expect(fetchMock.mock.calls.some(([path]) => String(path).includes('page=2&pageSize=10'))).toBe(false);
  });

  it('một trang vẫn hiện Trang 1/1 với hai nút disabled; tổng 0 mới ẩn điều khiển', async () => {
    stubPaged(10);
    renderScreen();
    expect(await screen.findByText('Trang 1/1', {}, { timeout: 3000 })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Trang trước' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Trang sau' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('tổng 0 ẩn điều khiển phân trang', async () => {
    stubPaged(0);
    renderScreen();
    expect(await screen.findByText('Chưa có dữ liệu giải pháp', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByLabelText('Số bài/trang')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Trang trước' })).toBeNull();
  });

  it('Phân trang: Trước/Sau đổi trang, ghi URL và tải đúng trang mới', async () => {
    stubPaged(60);
    renderScreen();
    expect(await screen.findAllByRole('link', { name: /^Xem chi tiết:/ }, { timeout: 3000 })).toHaveLength(10);
    expect(screen.getByText('Trang 1/6')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Trang trước' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(window.location.search).toBe('?page=2');
    await waitFor(() => expect(screen.getByText('Trang 2/6')).toBeTruthy());
    expect(await screen.findByRole('link', { name: 'Xem chi tiết: Giải pháp 10' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(window.location.search).toBe('');
    await waitFor(() => expect(screen.getByText('Trang 1/6')).toBeTruthy());
    expect(await screen.findByRole('link', { name: 'Xem chi tiết: Giải pháp 0' })).toBeTruthy();
  });

  it('?page=0 không hợp lệ → trang 1', async () => {
    const fetchMock = stubPaged(60);
    openAt('page=0');
    renderScreen();
    expect(await screen.findAllByRole('link', { name: /^Xem chi tiết:/ }, { timeout: 3000 })).toHaveLength(10);
    expect(fetchMock.mock.calls.some(([path]) => /page=1&pageSize=10(&|$)/.test(String(path)))).toBe(true);
    expect(window.location.search).toBe('');
  });

  it('?page=999 vượt tổng trang → tự về trang cuối', async () => {
    stubPaged(60);
    openAt('page=999');
    renderScreen();
    expect(await screen.findByText('Trang 6/6', {}, { timeout: 3000 })).toBeTruthy();
    expect(window.location.search).toBe('?page=6');
    expect(await screen.findByRole('link', { name: 'Xem chi tiết: Giải pháp 50' })).toBeTruthy();
  });

  it('đổi filter khi đang ở trang 2 → về trang 1', async () => {
    stubPaged(60);
    renderScreen();
    expect(await screen.findAllByRole('link', { name: /^Xem chi tiết:/ }, { timeout: 3000 })).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(screen.getByText('Trang 2/6')).toBeTruthy());
    expect(window.location.search).toBe('?page=2');

    await selectFilter('Khả thi', 'Khả thi');
    expect(window.location.search).toBe('?feasibility=feasible');
    await waitFor(() => expect(screen.getByText('Trang 1/6')).toBeTruthy());
  });

  it('khoảng ngày gửi đúng query API và ghi URL', async () => {
    const fetchMock = stubPaged(60);
    renderScreen();
    expect(await screen.findAllByRole('link', { name: /^Xem chi tiết:/ }, { timeout: 3000 })).toHaveLength(10);
    openFilterRow();
    fireEvent.click(screen.getByRole('button', { name: /Khoảng ngày cập nhật/ }));
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-01-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(window.location.search).toBe('?updatedFrom=2026-01-01&updatedTo=2026-01-31');
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain(
        '/api/solutions?updatedFrom=2026-01-01&updatedTo=2026-01-31&page=1&pageSize=10&read=false&status=new&home=1',
      ),
    );
  });

  it('empty khi lọc khoảng ngày không có kết quả', async () => {
    stubApi(() => json({ data: [], pagination: { total: 0 } }));
    openAt('updatedFrom=2026-01-01');
    renderScreen();
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy giải pháp phù hợp' })).toBeTruthy();
    expect(screen.getByText('Không có kết quả cho các điều kiện đang lọc.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xoá bộ lọc' })).toBeTruthy();
  });

  it('link Chi tiết giữ filter ngày nhưng không mang trang', async () => {
    stubPaged(60);
    openAt('status=new&page=2');
    renderScreen();
    const [link] = await screen.findAllByRole('link', { name: /^Xem chi tiết:/ }, { timeout: 3000 });
    const href = link.getAttribute('href')!;
    expect(href).toContain('status=new');
    expect(href).not.toContain('page');
  });

  it('link Chi tiết không mang page/pageSize dù URL đang có pageSize; Trước/Sau giữ bộ lọc + pageSize', async () => {
    stubPaged(60);
    openAt('status=new&page=2&pageSize=15');
    renderScreen();
    const [link] = await screen.findAllByRole('link', { name: /^Xem chi tiết:/ }, { timeout: 3000 });
    const href = link.getAttribute('href')!;
    expect(href).toContain('status=new');
    expect(href).not.toContain('page');
    expect(await screen.findByText('Trang 2/4', {}, { timeout: 3000 })).toBeTruthy(); // ceil(60/15)

    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    // Tab Mới là mặc định nên URL chuẩn không ghi status, còn pageSize giữ nguyên (CR-050).
    expect(window.location.search).toBe('?pageSize=15');
    await waitFor(() => expect(screen.getByText('Trang 1/4')).toBeTruthy());
  });

  it('chọn Số bài/trang 5 → URL pageSize=5, localStorage nhớ, tải pageSize=5 và về trang 1', async () => {
    let release!: () => void;
    const holdPage = new Promise<void>((resolve) => { release = resolve; });
    const fetchMock = stubPaged(60, (pageSize) => pageSize === 5 ? holdPage : undefined);
    renderScreen();
    expect(await screen.findAllByRole('link', { name: /^Xem chi tiết:/ }, { timeout: 3000 })).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(screen.getByText('Trang 2/6')).toBeTruthy());

    const size = screen.getByRole('combobox', { name: 'Số bài/trang' });
    size.focus();
    fireEvent.click(size);
    expect(within(screen.getByRole('listbox', { name: 'Số bài/trang' })).getAllByRole('option').map(({ textContent }) => textContent))
      .toEqual(['5', '10', '15', '20', '25', '30']);
    fireEvent.click(screen.getByRole('option', { name: '10' }));
    expect(window.location.search).toBe('?page=2');
    expect(document.activeElement).toBe(size);
    fireEvent.click(size);
    fireEvent.click(screen.getByRole('option', { name: '5' }));
    expect(window.location.search).toBe('?pageSize=5');
    expect(window.localStorage.getItem('aih.libraryPageSize')).toBe('5');
    expect(screen.getByRole('combobox', { name: 'Số bài/trang' })).toBe(size);
    expect(document.activeElement).toBe(size);
    expect((screen.getByRole('button', { name: 'Trang sau' }) as HTMLButtonElement).disabled).toBe(true);
    release();
    expect(await screen.findAllByRole('link', { name: /^Xem chi tiết:/ })).toHaveLength(5);
    expect(screen.getByText('Trang 1/12')).toBeTruthy(); // 60/5
    expect(document.activeElement).toBe(size);
    await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => /pageSize=5(&|$)/.test(String(path)))).toBe(true));
  });

  it('chọn Số bài/trang 10 → URL bỏ pageSize, localStorage nhớ 10; URL thắng giá trị đã nhớ', async () => {
    stubPaged(60);
    window.localStorage.setItem('aih.libraryPageSize', '15');
    openAt('pageSize=20');
    renderScreen();
    expect(await screen.findByText('Trang 1/3', {}, { timeout: 3000 })).toBeTruthy(); // ceil(60/20)

    const size = screen.getByRole('combobox', { name: 'Số bài/trang' });
    fireEvent.keyDown(size, { key: 'Home' }); // mở danh sách, active = 5
    fireEvent.keyDown(size, { key: 'ArrowDown' }); // active = 10
    fireEvent.keyDown(size, { key: 'Enter' });
    expect(window.localStorage.getItem('aih.libraryPageSize')).toBe('10');
    expect(window.location.search).toBe('');
    await waitFor(() => expect(screen.getByText('Trang 1/6')).toBeTruthy());
  });

  it('URL pageSize=10 thắng localStorage, không bị thay bằng giá trị đã nhớ', async () => {
    const fetchMock = stubPaged(60);
    window.localStorage.setItem('aih.libraryPageSize', '5');
    openAt('pageSize=10');
    renderScreen();
    expect(await screen.findByText('Trang 1/6', {}, { timeout: 3000 })).toBeTruthy();
    await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => /pageSize=10(&|$)/.test(String(path)))).toBe(true));
    expect(fetchMock.mock.calls.some(([path]) => /pageSize=5(&|$)/.test(String(path)))).toBe(false);
  });

  it('mở lại Library không có URL pageSize → dùng giá trị đã nhớ trong localStorage', async () => {
    const fetchMock = stubPaged(60);
    window.localStorage.setItem('aih.libraryPageSize', '15');
    renderScreen();
    expect(await screen.findByText('Trang 1/4', {}, { timeout: 3000 })).toBeTruthy(); // ceil(60/15)
    expect(window.location.search).toBe('?pageSize=15');
    await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => /pageSize=15(&|$)/.test(String(path)))).toBe(true));
  });

  it('pageSize URL ngoài danh sách → dùng localStorage hợp lệ, không có thì 10', async () => {
    const fetchMock = stubPaged(60);
    window.localStorage.setItem('aih.libraryPageSize', '25');
    openAt('pageSize=24');
    renderScreen();
    await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => /pageSize=25(&|$)/.test(String(path)))).toBe(true));

    cleanup();
    window.localStorage.clear();
    openAt('pageSize=abc');
    renderScreen();
    await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => /pageSize=10(&|$)/.test(String(path)))).toBe(true));
  });

  it('đổi view lưu localStorage', async () => {
    stubApi(() => json({ data: mockSolutions, pagination: { total: 8 } }));
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));
    expect(window.localStorage.getItem('aih.libraryView')).toBe('list');
  });

  it.each(['grid', 'list'] as const)('thẻ %s có Thích, Shortlist, Đã đọc và liên kết Chi tiết', async (view) => {
    const solution = { ...mockSolutions[0], tags: undefined, customTags: undefined };
    stubShortlist(solution);
    window.localStorage.setItem('aih.libraryView', view);
    renderScreen();

    const card = await cardOf(solution.title);
    expect(card.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      `Thích: ${solution.title}`, `Danh sách rút gọn: ${solution.title}`, `Đã đọc: ${solution.title}`,
    ]);
  });

  it('bật Shortlist đặt Khả thi nên thẻ rời mục Không khả thi ngay, tải lại nền sau khi lưu (CR-057)', async () => {
    const solution = { ...mockSolutions[0], feasibility: 'not_feasible' as const, internalNote: 'Thiếu dữ liệu' };
    openAt('feasibility=not_feasible');
    const fetchMock = stubShortlist(solution);
    renderScreen();

    const card = await cardOf(solution.title);
    const button = card.getByRole<HTMLButtonElement>('button', { name: `Danh sách rút gọn: ${solution.title}` });
    const listCallsBefore = listCallsOf(fetchMock);
    expect(card.getByText('Không khả thi')).toBeTruthy();
    fireEvent.click(button);
    expect(screen.queryByRole('link', { name: `Xem chi tiết: ${solution.title}` })).toBeNull();

    await waitFor(() => expect(listCallsOf(fetchMock)).toBe(listCallsBefore + 1));
    const patches = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(patches.map(([path, init]) => [path, JSON.parse(String(init?.body))])).toEqual([
      [`/api/solutions/${solution.id}/evaluation`, { is_shortlisted: true, feasibility: 'feasible', is_read: true }],
    ]);
    expect(screen.queryByRole('link', { name: `Xem chi tiết: ${solution.title}` })).toBeNull();
  });

  it('đánh giá mới ở Chi tiết thắng GET Thư viện cũ và nhường cho lần tải sau', async () => {
    let stored: SolutionDTO = { ...mockSolutions[0], feasibility: 'feasible', internalNote: 'Ghi chú' };
    let holdNextList = false;
    let releaseList = () => {};
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path.startsWith('/api/tags') || /pageSize=(1|100)$/.test(path)) return json({ data: [], pagination: { total: 0 } });
      if (init?.method === 'PATCH') {
        stored = { ...stored, feasibility: 'not_feasible' };
        return json({ data: stored });
      }
      if (path === `/api/solutions/${stored.id}?read=false`) return json({ data: stored, previousId: null, nextId: null });
      const response = json({ data: [stored], pagination: { total: 1 } });
      if (!holdNextList) return response;
      holdNextList = false;
      return new Promise<Response>((resolve) => { releaseList = () => resolve(response); });
    }));
    render(<PicksProvider><LibraryScreen /><DetailScreen id={stored.id} query="" /></PicksProvider>);
    expect((await cardOf(stored.title)).getByText('Khả thi')).toBeTruthy();
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    const radio = await screen.findByRole('radio', { name: 'Không khả thi' });
    holdNextList = true;
    act(() => refreshResources());
    fireEvent.click(radio);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    await screen.findByText('Đã lưu đánh giá.');

    await act(async () => releaseList());
    expect((await cardOf(stored.title)).getByText('Không khả thi')).toBeTruthy();
    stored = { ...stored, feasibility: 'pending' };
    act(() => refreshResources());
    expect(await (await cardOf(stored.title)).findByText('Cần xem xét')).toBeTruthy();
  });

  it('thẻ giải pháp và badge Lĩnh vực hiện chấm đúng màu thẻ, tên nút thẻ không đổi', async () => {
    const solution = { ...mockSolutions[0], domain: 'tourism', tags: 'camera', customTags: '' };
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      const params = new URL(path, window.location.origin).searchParams;
      if (path.startsWith('/api/tags')) return json({ data: [
        { groupKey: 'domain', tags: [{ slug: 'tourism', displayLabel: 'Du lịch', colorHex: '#3b82f6' }] },
        { groupKey: 'device_tag', tags: [{ slug: 'camera', displayLabel: 'Camera có AI', colorHex: '#22c55e' }] },
      ] });
      if (params.has('shortlisted')) return json({ data: [] });
      return json({ data: [solution], pagination: { total: 1 } });
    }));
    renderScreen();
    const link = await screen.findByRole('link', { name: 'Xem chi tiết: ' + solution.title });
    const card = within(link.closest('li')!);
    const dotColor = (element: HTMLElement) => element.querySelector<HTMLElement>('[aria-hidden="true"][style]')?.style.backgroundColor ?? null;

    const tag = await card.findByRole('button', { name: 'Camera có AI', pressed: false });
    expect(dotColor(tag)).toBe('rgb(34, 197, 94)');
    expect(dotColor(await card.findByText('Du lịch'))).toBe('rgb(59, 130, 246)');
  });

  it('cùng slug ở hai nhóm: API trả custom trước device thì thẻ giải pháp lấy màu và tên device', async () => {
    const solution = { ...mockSolutions[0], domain: 'tourism', tags: 'camera', customTags: '' };
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      const params = new URL(path, window.location.origin).searchParams;
      // Thứ tự nhóm giống API (ORDER BY group_key): custom_tag đứng trước device_tag.
      if (path.startsWith('/api/tags')) return json({ data: [
        { groupKey: 'custom_tag', tags: [{ slug: 'camera', displayLabel: 'Camera nội bộ', colorHex: '#3b82f6' }] },
        { groupKey: 'device_tag', tags: [{ slug: 'camera', displayLabel: 'Camera có AI', colorHex: '#22c55e' }] },
      ] });
      if (params.has('shortlisted')) return json({ data: [] });
      return json({ data: [solution], pagination: { total: 1 } });
    }));
    renderScreen();
    const link = await screen.findByRole('link', { name: 'Xem chi tiết: ' + solution.title });
    const card = within(link.closest('li')!);
    const tag = await card.findByRole('button', { name: 'Camera có AI', pressed: false });
    expect(tag.querySelector<HTMLElement>('[aria-hidden="true"][style]')?.style.backgroundColor).toBe('rgb(34, 197, 94)');
  });

  it('hiện tất cả thẻ được gắn và dùng chung bộ lọc Thẻ với URL', async () => {
    const slugWithoutLabel = 'khong-co-nhan-' + 'dai'.repeat(20);
    const solution = {
      ...mockSolutions[0],
      tags: ' camera | | shared ',
      customTags: 'shared | ' + slugWithoutLabel,
    };
    const otherSolution = { ...solution, id: 'other', title: 'Giải pháp khác', tags: '', customTags: 'shared' };
    const cameraOnly = { ...solution, id: 'camera-only', title: 'Giải pháp chỉ có Camera', tags: 'camera', customTags: '' };
    const untagged = { ...solution, id: 'empty', title: 'Giải pháp không có thẻ', tags: '', customTags: undefined };
    const base = { search: 'Huế', sort: 'oldest', domain: solution.domain, status: solution.status };
    url.search = new URLSearchParams(base).toString();
    const fetchList = vi.fn(async (path: string) => {
      const params = new URL(path, window.location.origin).searchParams;
      if (path.startsWith('/api/tags')) return json({ data: [
        { groupKey: 'device_tag', tags: [{ slug: 'camera', displayLabel: 'Camera có AI' }] },
        { groupKey: 'custom_tag', tags: [{ slug: 'shared', displayLabel: 'Thẻ chung' }] },
      ] });
      if (params.has('shortlisted')) return json({ data: [] });
      const selected = params.get('tags')?.split(',');
      const data = [solution, otherSolution, cameraOnly, untagged].filter((item) =>
        !selected || selected.every((slug) => solutionTagSlugs(item).includes(slug)),
      );
      return json({ data, pagination: { total: data.length } });
    });
    vi.stubGlobal('fetch', fetchList);
    const rendered = renderScreen();
    const card = async (title: string) => {
      const link = await screen.findByRole('link', { name: 'Xem chi tiết: ' + title });
      return within(link.closest('li')!);
    };
    const original = await card(solution.title);
    expect((await card(untagged.title)).queryByRole('list', { name: 'Thẻ' })).toBeNull();
    const tags = () => within(original.getByRole('list', { name: 'Thẻ' }));
    await tags().findByRole('button', { name: 'Camera có AI', pressed: false });
    expect(tags().getAllByRole('button')).toHaveLength(3);
    expect(tags().getAllByRole('button', { name: 'Thẻ chung' })).toHaveLength(1);
    expect(tags().getByRole('button', { name: slugWithoutLabel, pressed: false })).toBeTruthy();
    for (const label of [solution.domain, FEASIBILITY[solution.feasibility].label, STATUS[solution.status].label]) {
      expect(original.getAllByText(label).length).toBeGreaterThan(0);
      expect(original.queryByRole('button', { name: label })).toBeNull();
    }
    // Badge Công nghệ bỏ khỏi thẻ (CR-068): chỉ còn ở xem nhanh và xem đầy đủ.
    expect(original.queryByText(TECH_LABEL[solution.techType])).toBeNull();
    fireEvent.click(tags().getByRole('button', { name: 'Camera có AI' }));

    const labelButton = async (name: string, pressed: boolean) =>
      (await card(solution.title)).getByRole('button', { name, pressed });
    const selectedTags = () => new URLSearchParams(window.location.search).get('tags');
    expect(await labelButton('Camera có AI', true)).toBeTruthy();
    expect(selectedTags()).toBe('camera');
    expect((await card(cameraOnly.title)).getByRole('button', { name: 'Camera có AI', pressed: true })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Xem chi tiết: ' + otherSolution.title })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));
    fireEvent.click(await labelButton('Thẻ chung', false));
    expect(selectedTags()).toBe('camera,shared');
    expect(await labelButton('Thẻ chung', true)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Xem chi tiết: ' + cameraOnly.title })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Xem chi tiết: ' + otherSolution.title })).toBeNull();
    fireEvent.click(await labelButton('Camera có AI', true));
    expect((await card(otherSolution.title)).getByRole('button', { name: 'Thẻ chung', pressed: true })).toBeTruthy();
    expect(await labelButton('Camera có AI', false)).toBeTruthy();
    expect(selectedTags()).toBe('shared');
    expect(fetchList.mock.calls.some(([path]) => {
      const params = new URL(path, window.location.origin).searchParams;
      return params.get('pageSize') === '10' && params.get('tags') === 'shared' &&
        Object.entries(base).every(([key, value]) => params.get(key) === value);
    })).toBe(true);

    url.search = window.location.search;
    rendered.unmount();
    renderScreen();
    expect(await labelButton('Thẻ chung', true)).toBeTruthy();
    expect((await card(solution.title)).getByRole('link', { name: /^Xem chi tiết:/ }).getAttribute('href')).toContain(window.location.search);
    fireEvent.click(await labelButton('Thẻ chung', true));
    expect(await labelButton('Thẻ chung', false)).toBeTruthy();
    expect(selectedTags()).toBeNull();
  });

  it('tiêu đề và Chi tiết cùng mở một trang; thân thẻ không phải liên kết (CR-045, CR-061)', async () => {
    const solution = mockSolutions[0];
    stubApi(() => json({ data: [solution], pagination: { total: 1 } }));
    renderScreen();

    const detail = await screen.findByRole('link', { name: `Xem chi tiết: ${solution.title}` });
    const title = screen.getByRole('link', { name: solution.title });
    expect(title.getAttribute('href')).toBe(detail.getAttribute('href'));
    expect(new URL(title.getAttribute('href')!, 'http://localhost').searchParams.has('page')).toBe(false);
    expect((await cardOf(solution.title)).getAllByRole('link')).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /^Xem chi tiết:/ })).toHaveLength(1);
    expect(detail.className).not.toContain('after:');
    expect(detail.closest('[class*="isolate"]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));
    const listDetail = await screen.findByRole('link', { name: `Xem chi tiết: ${solution.title}` });
    const listTitle = screen.getByRole('link', { name: solution.title });
    expect(listTitle.getAttribute('href')).toBe(listDetail.getAttribute('href'));
    expect((await cardOf(solution.title)).getAllByRole('link')).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /^Xem chi tiết:/ })).toHaveLength(1);
    expect(listDetail.className).not.toContain('after:');
    expect(listDetail.closest('[class*="isolate"]')).toBeNull();
  });

  it('chỉ đặt ảnh cạnh tiêu đề ở dạng danh sách, phần thông tin dưới vẫn dùng cả thẻ', async () => {
    const solution = { ...mockSolutions[0], imageUrl: 'https://example.com/library.jpg', metrics: '95%' };
    stubApi(() => json({ data: [solution], pagination: { total: 1 } }));
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));

    const title = await screen.findByRole('heading', { name: solution.title });
    const image = screen.getByRole('img', { name: solution.title });
    const introduction = title.parentElement?.parentElement;
    const detail = screen.getByRole('link', { name: `Xem chi tiết: ${solution.title}` });
    expect(introduction?.contains(image)).toBe(true);
    expect(introduction?.contains(screen.getByText(solution.location))).toBe(false);
    expect(introduction?.contains(detail)).toBe(false);
    expect(image.getAttribute('src')).toBe(solution.imageUrl);

    const thumbnail = image.parentElement;
    fireEvent.error(image);
    const placeholder = screen.getByRole('img', { name: `Chưa có ảnh: ${solution.title}` });
    expect(placeholder.parentElement).toBe(thumbnail);
    expect(placeholder.classList.contains('aspect-video')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng lưới' }));
    const gridTitle = screen.getByRole('heading', { name: solution.title });
    const gridImage = screen.getByRole('img', { name: solution.title });
    expect(gridTitle.parentElement?.parentElement?.contains(gridImage)).toBe(false);
    expect(gridImage.classList.contains('aspect-video')).toBe(true);
    expect(gridImage.classList.contains('w-full')).toBe(true);
  });

  it('dạng danh sách có Lĩnh vực và Khả thi trong hàng; không có Công nghệ, chỉ số hay phần cứng (CR-068)', async () => {
    const solution = { ...mockSolutions[0], techType: 'software', hardware: 'Camera ABC', metrics: '95%' };
    stubApi(() => json({ data: [solution], pagination: { total: 1 } }));
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));

    const item = await cardOf(solution.title);
    expect(item.getByText(FEASIBILITY[solution.feasibility].label)).toBeTruthy();
    expect(item.getByText(solution.domain)).toBeTruthy();
    expect(item.queryByText(TECH_LABEL.software)).toBeNull();
    expect(item.queryByText('Camera ABC')).toBeNull();
    expect(item.queryByText('95%')).toBeNull();
    expect(item.queryByRole('list', { name: 'Chỉ số' })).toBeNull();
  });

  it('giữ chỗ cho ảnh thiếu trong thẻ danh sách', async () => {
    const solution = { ...mockSolutions[0], imageUrl: undefined };
    stubApi(() => json({ data: [solution], pagination: { total: 1 } }));
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));

    const placeholder = await screen.findByRole('img', { name: `Chưa có ảnh: ${solution.title}` });
    const title = screen.getByRole('heading', { name: solution.title });
    expect(title.parentElement?.parentElement?.contains(placeholder)).toBe(true);
    expect(placeholder.classList.contains('aspect-video')).toBe(true);
  });

  it('cho địa điểm dài xuống dòng trong cả hai chế độ hiển thị', async () => {
    const location = 'Huế'.repeat(100);
    stubApi(() => json({ data: [{ ...mockSolutions[0], location }], pagination: { total: 1 } }));
    renderScreen();

    for (const view of ['lưới', 'danh sách']) {
      fireEvent.click(screen.getByRole('button', { name: `Xem dạng ${view}` }));
      const locationText = await screen.findByText(location);
      expect(locationText.classList.contains('min-w-0')).toBe(true);
      expect(locationText.classList.contains('break-words')).toBe(true);
    }
  });

  it('empty khi chưa seed', async () => {
    stubApi(() => json({ data: [], pagination: { total: 0 } }));
    renderScreen();
    expect(await screen.findByRole('heading', { name: 'Chưa có dữ liệu giải pháp' })).toBeTruthy();
  });

  it('empty khi tìm không thấy', async () => {
    stubApi(() => json({ data: [], pagination: { total: 0 } }));
    renderScreen('zzz');
    expect(await screen.findByRole('button', { name: 'Xoá tìm kiếm' })).toBeTruthy();
  });

  it('error panel có Thử lại, giữ toolbar', async () => {
    stubApi(() => json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500));
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
    expect(screen.getByRole('searchbox')).toBeTruthy();
  });

  it('khôi phục search + sort từ URL (quay lại bằng Back)', async () => {
    url.search = 'search=Hu%E1%BA%BF&sort=oldest';
    stubApi(() => json({ data: mockSolutions, pagination: { total: 8 } }));
    renderScreen();
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('Huế');
    expect(screen.getByRole('combobox', { name: 'Sắp xếp' }).textContent).toBe('Cũ nhất');
  });

  it('ghi URL với state null để router của Next đồng bộ; không ghi khi URL không đổi', async () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    stubApi(() => json({ data: mockSolutions, pagination: { total: 8 } }));
    renderScreen();
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('combobox', { name: 'Sắp xếp' }));
    fireEvent.click(screen.getByRole('option', { name: 'Cũ nhất' }));
    expect(replace).toHaveBeenLastCalledWith(null, '', '/?sort=oldest');
  });

  it('tải shortlist lỗi → báo lỗi + thử lại, không kẹt skeleton', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: [] });
      if (path.includes('shortlisted=true')) {
        return fail ? json({ error: { code: 'INTERNAL', message: 'x' } }, 500) : json({ data: [mockSolutions[0]] });
      }
      return json({ data: mockSolutions, pagination: { total: 8 } });
    }));
    renderScreen();
    expect(await screen.findByText('Không tải được danh sách rút gọn.')).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.queryByText('Không tải được danh sách rút gọn.')).toBeNull());
    expect(screen.getByRole<HTMLButtonElement>('button', { name: `Danh sách rút gọn: ${mockSolutions[0].title}`, pressed: false }).disabled).toBe(false);
  });

  const tree = () => (
    <PicksProvider>
      <ShortlistErrorNotice />
      <LibraryScreen />
    </PicksProvider>
  );
  const searchbox = () => screen.getByRole('searchbox') as HTMLInputElement;
  const sortbox = () => screen.getByRole('combobox', { name: 'Sắp xếp' });

  it('URL đổi từ ngoài (bấm sidebar) → ô tìm + sort theo URL', () => {
    url.search = 'search=Hu%E1%BA%BF&sort=oldest';
    stubApi(() => json({ data: mockSolutions, pagination: { total: 8 } }));
    const { rerender } = render(tree());
    url.search = '';
    window.history.replaceState(null, '', '/');
    rerender(tree());
    expect(searchbox().value).toBe('');
    expect(sortbox().textContent).toBe('Mới nhất');
    expect(window.location.search).toBe('');
  });

  it('params của router trễ hơn URL thật → không đè chữ đang gõ (kể cả dấu cách cuối)', () => {
    stubApi(() => json({ data: mockSolutions, pagination: { total: 8 } }));
    const { rerender } = render(tree());
    fireEvent.change(searchbox(), { target: { value: 'ab ' } });
    url.search = 'search=a';
    rerender(tree());
    expect(searchbox().value).toBe('ab ');
    url.search = 'search=ab';
    rerender(tree());
    expect(searchbox().value).toBe('ab ');
  });
});

describe('trang chủ hết bài chưa đọc', () => {
  function stubHome(readTotal: number) {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: [] });
      if (path === '/api/solutions?read=true&pageSize=1') return json({ data: [], pagination: { total: readTotal } });
      return json({ data: [], pagination: { total: 0 } });
    }));
  }

  it('chưa có bài nào thì giữ câu hướng dẫn seed, không gợi mục Đã đọc', async () => {
    stubHome(0);
    renderScreen();
    expect(await screen.findByText('Chưa có dữ liệu giải pháp')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Xem mục Đã đọc' })).toBeNull();
  });

  it('đã đọc hết thì không nhắc seed và có đường sang mục Đã đọc', async () => {
    stubHome(3);
    renderScreen();
    expect(await screen.findByText('Không còn giải pháp chưa đọc')).toBeTruthy();
    expect(screen.queryByText(/Chạy lệnh seed/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Xem mục Đã đọc' }).getAttribute('href')).toBe('/solutions?read=1');
  });
});
