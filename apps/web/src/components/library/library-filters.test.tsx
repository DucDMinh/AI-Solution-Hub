import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider, usePicks } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { FEASIBILITY, TECH_LABEL } from '@/lib/solution-view';
import { LibraryScreen } from './library-screen';
import { openFilterRow } from './library-filter-row.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const groups = [
  { groupKey: 'domain', tags: [
    { id: 1, slug: 'tourism', displayLabel: 'Du lịch', count: 1 },
    { id: 2, slug: 'heritage', displayLabel: 'Di sản', count: 1 },
  ] },
  { groupKey: 'device_tag', tags: [{ id: null, slug: 'camera', displayLabel: 'Camera', count: 1 }] },
];
const solution = { ...mockSolutions[0], domain: 'tourism', metrics: 'a|b|c|d' };

/** Danh sách có cờ chỉ mở trong Thư viện; link `/?cờ` đã được redirect (CR-068). */
const listPath = (search: string) => (/(shortlisted|liked|read)=/.test(search) ? '/solutions' : '/');

function renderWith(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  render(
    <ToastProvider>
      <PicksProvider>
        <LibraryScreen variant={window.location.pathname === '/' ? 'home' : 'library'} />
      </PicksProvider>
    </ToastProvider>,
  );
  return fetchMock;
}

function renderLibrary(patchStatus = 200) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      return patchStatus === 200
        ? json({ data: { ...solution, isShortlisted: true, feasibility: 'feasible' } })
        : json({ error: { code: 'INTERNAL', message: 'x' } }, patchStatus);
    }
    if (path.startsWith('/api/tags')) return json({ data: groups });
    if (path.includes('shortlisted=true&pageSize=100')) return json({ data: [] });
    return json({ data: [solution], pagination: { total: 1 } });
  });
  return renderWith(fetchMock);
}

async function select(name: string, option: string) {
  openFilterRow();
  const trigger = screen.getByRole('combobox', { name: new RegExp(`^Lọc theo ${name}(, \\d+ đã chọn)?$`) });
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(await screen.findByRole('option', { name: option }));
  // Panel chọn nhiều ở lại mở sau khi tích (CR-032) — đóng bằng Escape như người dùng thật.
  fireEvent.keyDown(trigger, { key: 'Escape' });
}
const bookmark = () => screen.findByRole('button', { name: `Danh sách rút gọn: ${solution.title}` }) as Promise<HTMLButtonElement>;

describe('Lọc thư viện', () => {
  it('chọn filter ghi lên URL và gửi API; bỏ từng điều kiện và xoá hết', async () => {
    const fetchMock = renderLibrary();
    await clickChip('Du lịch');
    await select('Thẻ', 'Camera');
    await select('Khả thi', 'Khả thi');
    expect(window.location.search).toBe('?domain=tourism&feasibility=feasible&tags=camera');
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/solutions?domain=tourism&feasibility=feasible&tags=camera&page=1&pageSize=10&read=false&status=new&home=1'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ điều kiện Lĩnh vực: Du lịch' }));
    expect(window.location.search).toBe('?feasibility=feasible&tags=camera');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(window.location.search).toBe('');
  });

  it('lọc thêm nhiều lĩnh vực và bỏ cả nhóm bằng chip Tất cả', async () => {
    renderLibrary();
    await clickChip('Du lịch');
    await clickChip('Di sản');
    expect(window.location.search).toBe('?domain=tourism%2Cheritage');
    await clickChip('Tất cả');
    expect(window.location.search).toBe('');
  });

  // Lĩnh vực chuyển từ select sang chip (R-21): đánh dấu bằng aria-pressed thay cho badge "n đã chọn".
  it('chip Lĩnh vực có aria-pressed; bấm lại giá trị đang chọn thì bỏ nó', async () => {
    renderLibrary();
    await clickChip('Du lịch');
    expect(chip('Du lịch').getAttribute('aria-pressed')).toBe('true');
    expect(chip('Tất cả').getAttribute('aria-pressed')).toBe('false');
    await clickChip('Du lịch');
    expect(window.location.search).toBe('');
    expect(chip('Du lịch').getAttribute('aria-pressed')).toBe('false');
    expect(chip('Tất cả').getAttribute('aria-pressed')).toBe('true');
  });

  it('nút phễu có aria-expanded, đóng mặc định và tự mở lại khi bật bộ lọc đang ẩn (R-21)', async () => {
    const tagged = { ...solution, tags: 'camera', customTags: '' };
    const fetchMock = vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: groups });
      if (path.includes('shortlisted=true&pageSize=100')) return json({ data: [] });
      return json({ data: [tagged], pagination: { total: 1 } });
    });
    renderWith(fetchMock);

    const funnel = () => screen.getByRole('button', { name: 'Bộ lọc' });
    expect(funnel().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('group', { name: 'Bộ lọc' })).toBeNull();

    fireEvent.click(funnel());
    expect(funnel().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('group', { name: 'Bộ lọc' })).toBeTruthy();
    fireEvent.click(funnel());
    expect(screen.queryByRole('group', { name: 'Bộ lọc' })).toBeNull();

    // Bấm thẻ trên bài viết bật Thẻ → nhóm đó nằm trong hàng ẩn nên hàng tự mở ra.
    fireEvent.click(await screen.findByRole('button', { name: 'Camera', pressed: false }));
    expect(funnel().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('group', { name: 'Bộ lọc' })).toBeTruthy();
    expect(window.location.search).toBe('?tags=camera');
  });

  it('R-21: URL có bộ lọc nằm trong hàng ẩn thì hàng mở sẵn; URL chỉ có chip Lĩnh vực thì hàng đóng', async () => {
    url.search = 'techType=hybrid';
    window.history.replaceState(null, '', `/solutions?${url.search}`);
    renderLibrary();
    expect(screen.getByRole('button', { name: 'Bộ lọc' }).getAttribute('aria-expanded')).toBe('true');
    cleanup();
    url.search = 'domain=tourism';
    window.history.replaceState(null, '', `/solutions?${url.search}`);
    renderLibrary();
    expect(screen.getByRole('button', { name: 'Bộ lọc' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('khôi phục filter từ URL, bỏ giá trị enum lạ', async () => {
    url.search = 'shortlisted=1&status=bogus';
    window.history.replaceState(null, '', `${listPath(url.search)}?${url.search}`);
    renderLibrary();
    expect(screen.getByRole('button', { name: /^Chỉ mục đã chọn/ }).getAttribute('aria-pressed')).toBe('true');
    expect(window.location.search).toBe('?shortlisted=1');
  });

  it('link cũ ?shortlisted=true vẫn bật filter (chuẩn hoá về shortlisted=1)', async () => {
    url.search = 'shortlisted=true';
    window.history.replaceState(null, '', `${listPath(url.search)}?${url.search}`);
    renderLibrary();
    expect(screen.getByRole('button', { name: /^Chỉ mục đã chọn/ }).getAttribute('aria-pressed')).toBe('true');
    expect(window.location.search).toBe('?shortlisted=1');
  });

  it('bật/tắt filter Shortlist: URL shortlisted=1, API shortlisted=true, tắt thì tải lại đủ', async () => {
    const shortlistedOnly = { ...solution, id: 'short-1', title: 'Đã chọn', isShortlisted: true };
    const other = { ...solution, id: 'other-1', title: 'Chưa chọn' };
    const fetchMock = vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: groups });
      if (path === '/api/solutions?shortlisted=true&pageSize=100') return json({ data: [shortlistedOnly] });
      if (path.includes('shortlisted=true')) return json({ data: [shortlistedOnly], pagination: { total: 1 } });
      return json({ data: [shortlistedOnly, other], pagination: { total: 2 } });
    });
    // Bật/tắt tại chỗ là hành vi của Thư viện; ở Home nút này điều hướng sang /solutions (library-routes.test).
    window.history.replaceState(null, '', '/solutions');
    renderWith(fetchMock);
    openFilterRow();
    const cards = () => screen.findAllByRole('link', { name: /^Xem chi tiết:/ });
    expect(await cards()).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /^Chỉ mục đã chọn/ }));
    expect(window.location.search).toBe('?shortlisted=1');
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/solutions?shortlisted=true&page=1&pageSize=10'),
    );
    expect(await cards()).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /^Chỉ mục đã chọn/ }));
    expect(window.location.search).toBe('');
    await waitFor(() => expect(fetchMock.mock.calls.map(([path]) => path).at(-1)).toBe('/api/solutions?page=1&pageSize=10&read=false&status=new&home=1'));
    expect(await cards()).toHaveLength(2);
  });

  it('card: nhãn domain và khả thi, không còn danh sách chỉ số; trang chủ có tab Mới thay cho nhóm xếp chồng', async () => {
    renderLibrary();
    expect(await screen.findByRole('tab', { name: /^Mới/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Mới/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('heading', { name: /^Mới \(\d+\)$/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: /^Lưu trữ/ })).toBeNull();
    // Danh sách tối đa 3 chỉ số bỏ khỏi thẻ (CR-068) — xem ở xem nhanh/xem đầy đủ.
    expect(screen.queryByRole('list', { name: 'Chỉ số' })).toBeNull();
    // Nhãn Lĩnh vực và Khả thi phải nằm trong chính thẻ (scope `li`), không phải chip lọc phía trên.
    const card = within((await screen.findByRole('link', { name: `Xem chi tiết: ${solution.title}` })).closest('li')!);
    expect(card.getByText('Du lịch')).toBeTruthy();
    expect(card.getByText(FEASIBILITY[solution.feasibility].label)).toBeTruthy();
  });

  it('card không hiện Công nghệ, chỉ số hay dòng phần cứng dù bài có các trường đó (CR-068)', async () => {
    const hidden = { ...solution, techType: 'software', hardware: 'Camera ABC', metrics: 'a|b|c|d' };
    renderWith(vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: groups });
      if (path.includes('shortlisted=true&pageSize=100')) return json({ data: [] });
      return json({ data: [hidden], pagination: { total: 1 } });
    }));
    const card = within((await screen.findByRole('link', { name: `Xem chi tiết: ${hidden.title}` })).closest('li')!);
    expect(card.getByText('Du lịch')).toBeTruthy();
    expect(card.queryByText(TECH_LABEL.software)).toBeNull();
    expect(card.queryByText('Camera ABC')).toBeNull();
    expect(card.queryByRole('list', { name: 'Chỉ số' })).toBeNull();
  });
});

const combo = (name: string) => screen.getByRole('combobox', { name: new RegExp(`^Lọc theo ${name}(, \\d+ đã chọn)?$`) });

/** Đọc số bài hiển thị của phần tử (được nối qua aria-describedby, không nằm trong tên). */
function countOf(element: HTMLElement): string | null {
  const id = element.getAttribute('aria-describedby');
  return id ? document.getElementById(id)?.textContent ?? null : null;
}

/** Lĩnh vực là chip chọn nhiều luôn hiện trên thanh bộ lọc (R-21), không còn là combobox. */
const domainGroup = () => screen.getByRole('group', { name: 'Lọc theo Lĩnh vực' });
const chip = (label: string) => within(domainGroup()).getByRole('button', { name: label });

/** Bấm chip Lĩnh vực; chờ chip xuất hiện vì danh sách lĩnh vực về bằng API thẻ. */
async function clickChip(label: string) {
  fireEvent.click(await within(domainGroup()).findByRole('button', { name: label }));
}

/** Số bài của từng chip: nối qua aria-describedby như option của LibrarySelect (CR-055). */
function chipCounts(): Record<string, string | null> {
  return Object.fromEntries(within(domainGroup()).getAllByRole('button').map((button) => {
    const count = countOf(button);
    const text = button.textContent ?? '';
    return [count === null ? text : text.slice(0, -count.length), count] as const;
  }));
}

/** Mở một select, đọc số của từng lựa chọn rồi đóng lại. Không gọi trong `waitFor`: click đổi DOM sẽ lặp vô hạn. */
function optionCounts(name: string): Record<string, string | null> {
  openFilterRow();
  fireEvent.click(combo(name));
  const entries = screen.getAllByRole('option').map((option) => {
    const count = countOf(option);
    const label = count === null ? option.textContent! : option.textContent!.slice(0, -count.length);
    return [label, count] as const;
  });
  fireEvent.click(combo(name));
  return Object.fromEntries(entries);
}

function openAt(search: string) {
  url.search = search;
  window.history.replaceState(null, '', `${listPath(search)}?${search}`);
}

describe('Lọc nhiều giá trị', () => {
  it.each([
    ['Công nghệ', 'Kết hợp', 'Phần mềm', 'techType=hybrid%2Csoftware'],
    ['Khả thi', 'Khả thi', 'Cần xem xét', 'feasibility=feasible%2Cpending'],
    ['Quy mô', 'Nhỏ', 'Lớn', 'scaleTier=small%2Clarge'],
  ])('%s: chọn hai giá trị, badge theo số đã chọn, chip bỏ từng giá trị', async (group, first, second, expected) => {
    const fetchMock = renderLibrary();
    openFilterRow();
    expect(combo(group).getAttribute('aria-label')).toBe(`Lọc theo ${group}`);
    await select(group, first);
    expect(combo(group).getAttribute('aria-label')).toBe(`Lọc theo ${group}, 1 đã chọn`);
    await select(group, second);
    expect(window.location.search).toBe(`?${expected}`);
    expect(combo(group).getAttribute('aria-label')).toBe(`Lọc theo ${group}, 2 đã chọn`);
    fireEvent.click(combo(group));
    expect(screen.getByRole('listbox').getAttribute('aria-multiselectable')).toBe('true');
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(2);
    fireEvent.click(combo(group));
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain(`/api/solutions?${expected}&page=1&pageSize=10&read=false&status=new&home=1`),
    );
    fireEvent.click(screen.getByRole('button', { name: `Bỏ điều kiện ${group}: ${first}` }));
    expect(combo(group).getAttribute('aria-label')).toBe(`Lọc theo ${group}, 1 đã chọn`);
    expect(screen.getByRole('button', { name: `Bỏ điều kiện ${group}: ${second}` })).toBeTruthy();
  });

  it('lĩnh vực chọn nhiều bằng chip aria-pressed như các nhóm còn lại', async () => {
    renderLibrary();
    await clickChip('Du lịch');
    expect(chip('Du lịch').getAttribute('aria-pressed')).toBe('true');
    await clickChip('Di sản');
    expect(window.location.search).toBe('?domain=tourism%2Cheritage');
    expect(chip('Di sản').getAttribute('aria-pressed')).toBe('true');
    expect(chip('Tất cả').getAttribute('aria-pressed')).toBe('false');
  });

  it('khôi phục danh sách từ URL và bỏ riêng phần tử lạ', () => {
    openAt('feasibility=feasible,bogus,pending');
    renderLibrary();
    expect(combo('Khả thi').getAttribute('aria-label')).toBe('Lọc theo Khả thi, 2 đã chọn');
    expect(window.location.search).toBe('?feasibility=feasible%2Cpending');
  });

  it('link cũ một giá trị vẫn chọn đúng', async () => {
    openAt('feasibility=feasible');
    const fetchMock = renderLibrary();
    expect(combo('Khả thi').getAttribute('aria-label')).toBe('Lọc theo Khả thi, 1 đã chọn');
    expect(window.location.search).toBe('?feasibility=feasible');
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/solutions?feasibility=feasible&page=1&pageSize=10&read=false&status=new&home=1'),
    );
  });
});

describe('Số bài cạnh lựa chọn lọc', () => {
  /** Tổng theo từng giá trị filter enum, mỗi giá trị là một request `pageSize=1`. */
  // `status` không đếm như một bộ lọc (CR-050): tab chỉ là điều kiện nền của request.
  const totals: Record<string, Record<string, number>> = {
    techType: { hybrid: 1, software: 2 },
    feasibility: { feasible: 1, pending: 2, not_feasible: 0 },
    scaleTier: { small: 2, medium: 0, large: 0 },
  };

  function renderCounts(countsStatus = 200, shortlist: () => Promise<Response> = async () => json({ data: [{ id: 's1' }, { id: 's2' }] })) {
    return renderWith(vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: groups });
      if (path === '/api/solutions?shortlisted=true&pageSize=100') return shortlist();
      const params = new URL(path, window.location.origin).searchParams;
      if (params.get('page') === '1' && params.get('pageSize') === '1') {
        if (countsStatus !== 200) return json({ error: { code: 'INTERNAL', message: 'x' } }, countsStatus);
        const key = Object.keys(totals).find((name) => params.has(name));
        if (!key) return json({ data: [], pagination: { total: 0 } });
        return json({ data: [], pagination: { total: totals[key][params.get(key)!] ?? 0 } });
      }
      return json({ data: [], pagination: { total: 0 } });
    }));
  }

  const shortlistToggle = () => screen.getByRole('button', { name: /^Chỉ mục đã chọn/ }) as HTMLElement;

  /** Số theo enum đến từ request riêng: mở select một lần rồi đợi số xuất hiện. */
  async function waitForEnumCounts() {
    openFilterRow();
    fireEvent.click(combo('Công nghệ'));
    await waitFor(() => expect(countOf(screen.getByRole('option', { name: 'Kết hợp' }))).toBe('1'));
    fireEvent.click(combo('Công nghệ'));
  }

  it('đếm trên toàn bộ, không đổi theo tìm kiếm hay bộ lọc đang chọn; giá trị trống hiện 0', async () => {
    openAt('search=zzz');
    renderCounts();
    await waitForEnumCounts();
    await waitFor(() => expect(shortlistToggle().getAttribute('aria-label')).toBe('Chỉ mục đã chọn, 2 giải pháp'));
    expect(optionCounts('Công nghệ')).toEqual({ 'Tất cả': null, 'Kết hợp': '1', 'Phần mềm': '2' });
    expect(optionCounts('Khả thi')).toEqual({ 'Tất cả': null, 'Khả thi': '1', 'Cần xem xét': '2', 'Không khả thi': '0' });
    expect(optionCounts('Quy mô')).toEqual({ 'Tất cả': null, Nhỏ: '2', Vừa: '0', Lớn: '0' });
    await waitFor(() => expect(chipCounts()).toEqual({ 'Tất cả': null, 'Du lịch': '1', 'Di sản': '1' }));
    expect(optionCounts('Thẻ')).toEqual({ 'Tất cả': null, Camera: '1' });
  });

  it('pill Trạng thái đã bỏ; các lựa chọn lọc gộp cả hai tab và đổi tab không đếm lại', async () => {
    openAt('search=zzz&status=archive');
    const fetchMock = renderCounts();
    await waitForEnumCounts();
    expect(screen.queryByRole('combobox', { name: /^Lọc theo Trạng thái/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Bỏ điều kiện Trạng thái/ })).toBeNull();
    // Số đếm lựa chọn dùng cả hai tab và không kèm bộ lọc tìm kiếm.
    const enumCountPaths = () => fetchMock.mock.calls.map(([path]) => String(path)).filter((path) => /^\/api\/solutions\?(techType|feasibility|scaleTier)=/.test(path));
    await waitFor(() => expect(enumCountPaths().length).toBeGreaterThan(0));
    expect(enumCountPaths().every((path) => path.endsWith('&read=false&status=new%2Carchive&home=1'))).toBe(true);
    const tagCountPath = '/api/tags?read=false&status=new%2Carchive&home=1';
    expect(fetchMock.mock.calls.filter(([path]) => path === tagCountPath)).toHaveLength(1);
    const initialOptionRequests = enumCountPaths().length;
    fireEvent.click(screen.getByRole('tab', { name: /^Mới/ }));
    await waitFor(() => expect(fetchMock.mock.calls.map(([path]) => path)).toContain(
      '/api/solutions?search=zzz&page=1&pageSize=10&read=false&status=new&home=1',
    ));
    expect(enumCountPaths()).toHaveLength(initialOptionRequests);
    expect(fetchMock.mock.calls.filter(([path]) => path === tagCountPath)).toHaveLength(1);
    await waitFor(() => expect(chipCounts()['Du lịch']).toBe('1'));
    expect(optionCounts('Thẻ').Camera).toBe('1');
  });

  it('chưa tải được số thì ẩn số, bộ lọc vẫn dùng được', async () => {
    openAt('search=zzz');
    const fetchMock = renderCounts(500);
    await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => path.includes('pageSize=1'))).toBe(true));
    await waitFor(() => expect(chipCounts()['Du lịch']).toBe('1'));
    expect(optionCounts('Công nghệ')).toEqual({ 'Tất cả': null, 'Kết hợp': null, 'Phần mềm': null });
    await select('Công nghệ', 'Kết hợp');
    expect(window.location.search).toBe('?search=zzz&techType=hybrid');
  });

  it('ẩn số shortlist khi chưa tải xong shortlist', async () => {
    renderCounts(200, () => new Promise<Response>(() => undefined));
    await waitForEnumCounts();
    expect(countOf(shortlistToggle())).toBeNull();
    expect(shortlistToggle().textContent).toBe('Đã chọn');
    expect(shortlistToggle().getAttribute('aria-label')).toBe('Chỉ mục đã chọn');
  });
});

describe('Khoảng ngày cập nhật', () => {
  const dateTrigger = () => screen.getByRole('button', { name: /Khoảng ngày cập nhật/ });

  function openDates() {
    openFilterRow();
    fireEvent.click(dateTrigger());
    expect(dateTrigger().getAttribute('aria-expanded')).toBe('true');
  }

  function applyDates(from: string, to: string) {
    openDates();
    if (from) fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: from } });
    if (to) fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: to } });
    // Chưa bấm Áp dụng thì URL chưa đổi (nháp nằm trong popover).
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
  }

  it('áp dụng ngày trong popover ghi lên URL + API, chip hiện đủ khoảng, Xóa lọc bỏ ngày', async () => {
    const fetchMock = renderLibrary();
    applyDates('2026-01-01', '');
    expect(window.location.search).toBe('?updatedFrom=2026-01-01');
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/solutions?updatedFrom=2026-01-01&page=1&pageSize=10&read=false&status=new&home=1'),
    );
    expect(screen.getByRole('button', { name: 'Bỏ điều kiện Cập nhật: từ 01/01/2026' })).toBeTruthy();

    applyDates('', '2026-01-31');
    // Nháp mở lại từ query hiện tại nên đầu "từ" vẫn còn khi chỉ sửa đầu "đến".
    expect(window.location.search).toBe('?updatedFrom=2026-01-01&updatedTo=2026-01-31');
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain(
        '/api/solutions?updatedFrom=2026-01-01&updatedTo=2026-01-31&page=1&pageSize=10&read=false&status=new&home=1',
      ),
    );
    expect(screen.getByRole('button', { name: 'Bỏ điều kiện Cập nhật: từ 01/01/2026 đến 31/01/2026' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(window.location.search).toBe('');
    await waitFor(() => expect(fetchMock.mock.calls.map(([path]) => path).at(-1)).toBe('/api/solutions?page=1&pageSize=10&read=false&status=new&home=1'));
  });

  it('chip hiển thị DD/MM/YYYY trong khi URL/API vẫn giữ YYYY-MM-DD', async () => {
    const fetchMock = renderLibrary();
    // Khoảng hợp lệ (CR-033 chặn khoảng ngược nên không dùng 10/12 → 01/12 nữa).
    applyDates('2026-01-10', '2026-02-01');
    expect(window.location.search).toBe('?updatedFrom=2026-01-10&updatedTo=2026-02-01');
    expect(screen.getByRole('button', { name: 'Bỏ điều kiện Cập nhật: từ 10/01/2026 đến 01/02/2026' })).toBeTruthy();
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain(
        '/api/solutions?updatedFrom=2026-01-10&updatedTo=2026-02-01&page=1&pageSize=10&read=false&status=new&home=1',
      ),
    );
  });

  it('hai ô ngày max = hôm nay (giờ VN); ô Đến min theo ô Từ và cập nhật ngay khi đổi', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T18:00:00Z')); // UTC còn 10/12, VN đã 11/12
    renderLibrary();
    openDates();
    const from = screen.getByLabelText('Từ ngày');
    const to = screen.getByLabelText('Đến ngày');
    expect(from.getAttribute('max')).toBe('2026-12-11');
    expect(to.getAttribute('max')).toBe('2026-12-11');
    expect(to.getAttribute('min')).toBeNull();
    fireEvent.change(from, { target: { value: '2026-12-01' } });
    expect(to.getAttribute('min')).toBe('2026-12-01');
  });

  it('khoảng sai bị chặn: URL không đổi, popover vẫn mở, focus ô đúng rồi sửa lại là áp dụng được', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T04:00:00Z')); // 11:00 giờ VN → hôm nay 2026-12-10
    renderLibrary();

    // Khoảng ngược → focus ô Đến.
    applyDates('2026-12-05', '2026-12-01');
    expect(window.location.search).toBe('');
    expect(dateTrigger().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(screen.getByLabelText('Đến ngày'));

    // Từ ngày vượt hôm nay → focus ô Từ.
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(window.location.search).toBe('');
    expect(document.activeElement).toBe(screen.getByLabelText('Từ ngày'));

    // Đến ngày vượt hôm nay (Từ hợp lệ) → focus ô Đến.
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(window.location.search).toBe('');
    expect(dateTrigger().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(screen.getByLabelText('Đến ngày'));

    // Sửa về khoảng hợp lệ thì áp dụng được như cũ, popover đóng và trả focus về nút.
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-08' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(window.location.search).toBe('?updatedFrom=2026-12-01&updatedTo=2026-12-08');
    expect(dateTrigger().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(dateTrigger());
  });

  it('chỉ có đầu "đến ngày" vẫn hiển thị DD/MM/YYYY trên chip', () => {
    openAt('updatedTo=2026-01-31');
    renderLibrary();
    expect(screen.getByRole('button', { name: 'Bỏ điều kiện Cập nhật: đến 31/01/2026' })).toBeTruthy();
  });

  it('khôi phục khoảng ngày từ URL vào hai ô ngày trong popover', () => {
    openAt('updatedFrom=2026-01-01&updatedTo=2026-01-31');
    renderLibrary();
    openDates();
    expect((screen.getByLabelText('Từ ngày') as HTMLInputElement).value).toBe('2026-01-01');
    expect((screen.getByLabelText('Đến ngày') as HTMLInputElement).value).toBe('2026-01-31');
  });

  it('Escape đóng popover ngày và trả focus về nút', () => {
    renderLibrary();
    openDates();
    const input = screen.getByLabelText('Từ ngày');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(dateTrigger().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(dateTrigger());
  });

  it('Escape ngay trên nút mở (mở bằng bàn phím) cũng đóng và trả focus', () => {
    renderLibrary();
    openDates();
    fireEvent.keyDown(dateTrigger(), { key: 'Escape' });
    expect(dateTrigger().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(dateTrigger());
  });

  it('bỏ khoảng ngày bằng chip thì cả hai đầu mất, bộ lọc vẫn hiển thị số', async () => {
    openAt('updatedFrom=2026-01-01&updatedTo=2026-01-31');
    const fetchMock = renderLibrary();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ điều kiện Cập nhật: từ 01/01/2026 đến 31/01/2026' }));
    expect(window.location.search).toBe('');
    openDates();
    expect((screen.getByLabelText('Từ ngày') as HTMLInputElement).value).toBe('');
    fireEvent.keyDown(screen.getByLabelText('Từ ngày'), { key: 'Escape' });
    await waitFor(() => expect(fetchMock.mock.calls.map(([path]) => path).at(-1)).toBe('/api/solutions?page=1&pageSize=10&read=false&status=new&home=1'));
  });
});

describe('Shortlist', () => {
  it('gửi Shortlist, Khả thi và Đã đọc trong cùng PATCH; trên Trang chủ thẻ rời ngay (CR-061)', async () => {
    const fetchMock = renderLibrary();
    const button = await bookmark();
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect(screen.queryByRole('button', { name: `Danh sách rút gọn: ${solution.title}` })).toBeNull();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!;
    expect(call[0]).toBe(`/api/solutions/${solution.id}/evaluation`);
    expect(JSON.parse(String(call[1]?.body))).toEqual({ is_shortlisted: true, feasibility: 'feasible', is_read: true });
  });

  it('lỗi thì hoàn lại và báo', async () => {
    renderLibrary(500);
    const button = await bookmark();
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect(await screen.findByText('Không lưu được danh sách rút gọn. Thử lại sau.')).toBeTruthy();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(within(button.closest('li')!).getByText('Cần xem xét')).toBeTruthy();
  });
});

function LikeCount() {
  return <output aria-label="Số bài đã thích">{usePicks().likedCount}</output>;
}

describe('Đã thích', () => {
  it('lọc theo URL, bỏ thích rời ngay, tải lại sau khi lưu và cập nhật số đếm riêng (CR-057)', async () => {
    openAt('liked=true');
    let stored = { ...solution, isLiked: true };
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.startsWith('/api/tags') || path.endsWith('pageSize=100')) return json({ data: [] });
      if (init?.method === 'PATCH') {
        const patch = JSON.parse(String(init.body)) as { is_liked: boolean };
        stored = { ...stored, isLiked: patch.is_liked };
        return json({ data: stored });
      }
      const data = path.includes('liked=true') && !stored.isLiked ? [] : [stored];
      return json({ data, pagination: { total: data.length } });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<PicksProvider><LikeCount /><LibraryScreen variant={window.location.pathname === '/' ? 'home' : 'library'} /></PicksProvider>);

    const link = await screen.findByRole('link', { name: `Xem chi tiết: ${solution.title}` });
    expect(link.getAttribute('href')).toBe(`/solutions/${solution.id}?liked=1`);
    expect(window.location.search).toBe('?liked=1');
    openFilterRow();
    expect(screen.queryByRole('combobox', { name: 'Lọc theo Đã thích' })).toBeNull();
    expect(screen.getByLabelText('Số bài đã thích').textContent).toBe('1');
    const button = screen.getByRole('button', { name: `Thích: ${solution.title}`, pressed: true });
    fireEvent.click(button);
    // Bỏ thích: thẻ rời ngay, trước khi PATCH trả về (CR-057).
    expect(screen.queryByRole('link', { name: `Xem chi tiết: ${solution.title}` })).toBeNull();
    await waitFor(() => expect(screen.getByLabelText('Số bài đã thích').textContent).toBe('0'));
    await screen.findByText('Không tìm thấy giải pháp phù hợp');
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/solutions?liked=true&page=1&pageSize=10')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: `Xem chi tiết: ${solution.title}` })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bỏ điều kiện Đã thích' })).toBeNull();
    expect(window.location.search).toBe('?liked=1');
  });

  it('Like và Shortlist giữ trạng thái riêng khi bấm liên tiếp, lỗi Like không hoàn lại Shortlist', async () => {
    // Mục Đã đọc: bật Shortlist đặt Đã đọc nên thẻ vẫn ở lại, các nút không bị gỡ khỏi DOM (CR-061).
    openAt('read=1');
    const readSolution = { ...solution, isRead: true };
    let releaseLike = () => {};
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.startsWith('/api/tags') || path.endsWith('pageSize=100')) return json({ data: [] });
      if (init?.method !== 'PATCH') return json({ data: [readSolution], pagination: { total: 1 } });
      const patch = JSON.parse(String(init.body)) as { is_liked?: boolean };
      if (patch.is_liked !== undefined) {
        return new Promise<Response>((resolve) => {
          releaseLike = () => resolve(json({ error: { message: 'x' } }, 500));
        });
      }
      return json({ data: { ...readSolution, isShortlisted: true, feasibility: 'feasible' } });
    });
    renderWith(fetchMock);
    const like = await screen.findByRole<HTMLButtonElement>('button', { name: `Thích: ${solution.title}` });
    const shortlist = await bookmark();
    fireEvent.click(like);
    fireEvent.click(shortlist);
    fireEvent.click(like);
    expect(like.disabled).toBe(true);
    expect(like.getAttribute('aria-pressed')).toBe('true');
    expect(shortlist.getAttribute('aria-pressed')).toBe('true');
    await act(async () => releaseLike());
    await screen.findByText('Không lưu được trạng thái Thích. Thử lại sau.');
    await waitFor(() => expect(shortlist.disabled).toBe(false));
    expect(like.getAttribute('aria-pressed')).toBe('false');
    expect(shortlist.getAttribute('aria-pressed')).toBe('true');
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(2);
  });
});

describe('Đã đọc', () => {
  const readButton = (pressed: boolean) =>
    screen.findByRole<HTMLButtonElement>('button', { name: `Đã đọc: ${solution.title}`, pressed });

  function setupRead(initialRead: boolean, patchStatus = 200) {
    let stored = { ...solution, isRead: initialRead, isLiked: true, isShortlisted: true };
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      const params = new URL(path, window.location.origin).searchParams;
      const read = params.get('read');
      const matches = read === null || stored.isRead === (read === 'true');
      if (init?.method === 'PATCH') {
        if (patchStatus !== 200) return json({ error: { message: 'x' } }, patchStatus);
        const patch = JSON.parse(String(init.body)) as { is_read: boolean };
        stored = { ...stored, isRead: patch.is_read };
        return json({ data: stored });
      }
      if (path.startsWith('/api/tags')) {
        return json({ data: read === null ? groups : groups.map((group) => ({
          ...group, tags: group.tags.map((tag) => ({ ...tag, displayLabel: 'Nhãn ở nguồn đếm', count: matches ? 1 : 0 })),
        })) });
      }
      return json({ data: matches ? [stored] : [], pagination: { total: matches ? 1 : 0 } });
    });
    renderWith(fetchMock);
    return { fetchMock, getStored: () => stored };
  }

  it('ẩn khỏi trang chủ, giữ focus, làm mới số đếm và có lối sang mục Đã đọc', async () => {
    const { fetchMock, getStored } = setupRead(false);
    const button = await readButton(false);
    await waitFor(() => expect(chipCounts()['Du lịch']).toBe('1'));
    act(() => button.focus());
    fireEvent.click(button);
    // Bài rời trang chủ ngay khi bấm, không chờ API (CR-051).
    expect(screen.queryByRole('button', { name: `Đã đọc: ${solution.title}` })).toBeNull();
    expect((await screen.findByRole('link', { name: 'Xem mục Đã đọc' })).getAttribute('href')).toBe('/solutions?read=1');
    expect(screen.queryByRole('link', { name: `Xem chi tiết: ${solution.title}` })).toBeNull();
    expect(screen.queryByText(/Chạy lệnh seed/)).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Tìm kiếm và lọc giải pháp' }));
    await waitFor(() => expect(screen.getByTestId('library-total').textContent).toBe('0'));
    await waitFor(() => expect(chipCounts()['Du lịch']).toBe('0'));
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/tags?read=false&status=new%2Carchive&home=1')).toHaveLength(2);
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/solutions?feasibility=pending&page=1&pageSize=1&read=false&status=new%2Carchive&home=1')).toHaveLength(2);
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/solutions?read=true&pageSize=1')).toHaveLength(2);
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/solutions?page=1&pageSize=1&read=false&status=new%2Carchive&home=1')).toHaveLength(2);
    expect(JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')?.[1]?.body))).toEqual({ is_read: true });
    expect(getStored()).toMatchObject({ ...solution, isRead: true, isLiked: true, isShortlisted: true });
  });

  it('chuyển focus về thanh lọc khi thẻ rời danh sách mà không cuộn trang', async () => {
    setupRead(false);
    const button = await readButton(false);
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    act(() => button.focus());
    fireEvent.click(button);
    const toolbar = screen.getByRole('region', { name: 'Tìm kiếm và lọc giải pháp' });
    await waitFor(() => expect(document.activeElement).toBe(toolbar));
    const toolbarCall = focus.mock.contexts.indexOf(toolbar);
    expect(toolbarCall).toBeGreaterThanOrEqual(0);
    expect(focus.mock.calls[toolbarCall]).toEqual([{ preventScroll: true }]);
    focus.mockRestore();
  });

  it('bỏ đánh dấu Đã đọc trả bài về trang chủ và giữ nguyên mục đang xem', async () => {
    openAt('read=1');
    const { fetchMock, getStored } = setupRead(true);
    const button = await readButton(true);
    expect(screen.getByRole('link', { name: `Xem chi tiết: ${solution.title}` }).getAttribute('href')).toContain('?read=1');
    openFilterRow();
    expect(screen.queryByRole('combobox', { name: 'Lọc theo Đã đọc' })).toBeNull();
    expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/tags?read=true');
    fireEvent.click(button);
    // Đang ở Đã đọc: bỏ đánh dấu thì bài rời danh sách ngay, không chờ API (CR-051).
    expect(screen.queryByRole('button', { name: `Đã đọc: ${solution.title}` })).toBeNull();
    await screen.findByText('Không tìm thấy giải pháp phù hợp');
    expect(getStored().isRead).toBe(false);
    expect(screen.queryByRole('button', { name: 'Bỏ điều kiện Đã đọc' })).toBeNull();
    expect(window.location.search).toBe('?read=1');
  });

  it.each(['liked', 'shortlisted'])('%s vẫn xem bài đã đọc, đếm trong phạm vi của mục', async (key) => {
    openAt(`${key}=1`);
    const { fetchMock } = setupRead(true);
    expect(await readButton(true)).toBeTruthy();
    const paths = fetchMock.mock.calls.map(([path]) => path);
    expect(paths).toContain(`/api/solutions?${key}=true&page=1&pageSize=10`);
    expect(paths).toContain(`/api/solutions?feasibility=pending&page=1&pageSize=1&${key}=true`);
    expect(paths.filter((path) => path.startsWith('/api/tags'))).toEqual(['/api/tags', `/api/tags?${key}=true`]);
  });

  it('lỗi lưu thì hoàn lại trạng thái, giữ thẻ và không tải lại danh sách', async () => {
    const { fetchMock } = setupRead(false, 500);
    const button = await readButton(false);
    act(() => button.focus());
    fireEvent.click(button);
    // Bài rời danh sách ngay khi bấm; lỗi lưu thì hiện lại (CR-051).
    expect(screen.queryByRole('button', { name: `Đã đọc: ${solution.title}` })).toBeNull();
    await screen.findByText('Không lưu được trạng thái Đã đọc. Thử lại sau.');
    expect(document.activeElement).toBe(await readButton(false));
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/solutions?page=1&pageSize=10&read=false&status=new&home=1')).toHaveLength(1);
  });
});

describe('Chấm màu thẻ ở bộ lọc', () => {
  const colored = [
    { groupKey: 'domain', tags: [
      { id: 1, slug: 'tourism', displayLabel: 'Du lịch', colorHex: '#3b82f6', count: 1 },
      { id: 2, slug: 'heritage', displayLabel: 'Di sản', count: 1 },
    ] },
    { groupKey: 'device_tag', tags: [{ id: null, slug: 'camera', displayLabel: 'Camera', colorHex: '#f59e0b', count: 1 }] },
  ];
  // Chấm có `style`; ô checkbox và icon cũng aria-hidden nhưng không có style.
  const dotColor = (element: HTMLElement) => element.querySelector<HTMLElement>('[aria-hidden="true"][style]')?.style.backgroundColor ?? null;

  it('Lĩnh vực và Thẻ hiện chấm trong lựa chọn và chip, giá trị chưa có màu không có chấm', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: colored });
      if (path.includes('shortlisted=true&pageSize=100')) return json({ data: [] });
      return json({ data: [solution], pagination: { total: 1 } });
    }));
    render(
      <ToastProvider>
        <PicksProvider>
          <LibraryScreen variant={window.location.pathname === '/' ? 'home' : 'library'} />
        </PicksProvider>
      </ToastProvider>,
    );

    // Chip Lĩnh vực hiện chấm màu của thẻ (CR-058); giá trị chưa có màu thì không có chấm.
    expect(dotColor(await within(domainGroup()).findByRole('button', { name: 'Du lịch' }))).toBe('rgb(59, 130, 246)');
    expect(dotColor(await within(domainGroup()).findByRole('button', { name: 'Di sản' }))).toBeNull();
    await clickChip('Du lịch');
    expect(dotColor(screen.getByRole('button', { name: 'Bỏ điều kiện Lĩnh vực: Du lịch' }))).toBe('rgb(59, 130, 246)');

    openFilterRow();
    const tags = screen.getByRole('combobox', { name: 'Lọc theo Thẻ' });
    fireEvent.click(tags);
    fireEvent.click(await screen.findByRole('option', { name: 'Camera' }));
    fireEvent.keyDown(tags, { key: 'Escape' });
    expect(dotColor(screen.getByRole('button', { name: 'Bỏ điều kiện Thẻ: Camera' }))).toBe('rgb(245, 158, 11)');
  });

  // Chip hiện nhãn đã tra; URL có thể chứa nhãn hiển thị thay cho slug, chấm vẫn phải đúng.
  async function renderChips(tagGroups: typeof colored, search: string) {
    url.search = search;
    window.history.replaceState(null, '', `${listPath(search)}?${search}`);
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: tagGroups });
      if (path.includes('shortlisted=true&pageSize=100')) return json({ data: [] });
      return json({ data: [solution], pagination: { total: 1 } });
    }));
    render(
      <ToastProvider>
        <PicksProvider>
          <LibraryScreen variant={window.location.pathname === '/' ? 'home' : 'library'} />
        </PicksProvider>
      </ToastProvider>,
    );
  }

  it('cùng slug ở hai nhóm, API trả custom trước: chip Thẻ lấy màu device như thẻ giải pháp', async () => {
    await renderChips([
      { groupKey: 'custom_tag', tags: [{ id: 3, slug: 'camera', displayLabel: 'Camera nội bộ', colorHex: '#3b82f6', count: 1 }] },
      { groupKey: 'device_tag', tags: [{ id: null, slug: 'camera', displayLabel: 'Camera AI', colorHex: '#22c55e', count: 1 }] },
    ], 'tags=camera');
    const chip = await screen.findByRole('button', { name: 'Bỏ điều kiện Thẻ: Camera AI' });
    expect(dotColor(chip)).toBe('rgb(34, 197, 94)');
  });

  it('URL lưu nhãn hiển thị thay vì slug: chip vẫn có chấm màu của thẻ đó', async () => {
    await renderChips([
      { groupKey: 'device_tag', tags: [{ id: null, slug: 'camera-ai', displayLabel: 'Camera AI', colorHex: '#22c55e', count: 1 }] },
    ], 'tags=Camera+AI');
    const chip = await screen.findByRole('button', { name: 'Bỏ điều kiện Thẻ: Camera AI' });
    expect(dotColor(chip)).toBe('rgb(34, 197, 94)');
  });
});
