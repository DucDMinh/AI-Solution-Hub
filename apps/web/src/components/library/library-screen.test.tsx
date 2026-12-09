import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { PicksProvider, ShortlistErrorNotice } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { FEASIBILITY, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { LibraryScreen } from './library-screen';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search) }));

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
    if (path.includes('pageSize=1&') || path.endsWith('pageSize=1')) return json({ data: [], pagination: { total: 8 } });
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

describe('LibraryScreen', () => {
  it('loading 6 skeleton rồi render card, toggle aria-pressed', async () => {
    stubApi(() => json({ data: mockSolutions, pagination: { total: 8 } }));
    renderScreen();
    expect(screen.getAllByTestId('card-skeleton')).toHaveLength(6);
    expect(await screen.findAllByRole('link', { name: /^Chi tiết:/ })).toHaveLength(8);
    const bookmark = screen.getByRole('button', { name: `Shortlist: ${mockSolutions[0].title}` });
    expect(bookmark.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(bookmark);
    expect(bookmark.getAttribute('aria-pressed')).toBe('true');
  });

  it('tải đủ 150 dòng qua nhiều trang, không cắt ở 100', async () => {
    const many = Array.from({ length: 150 }, (_, index) => ({
      ...mockSolutions[index % mockSolutions.length],
      id: `bulk-${index}`,
      title: `Giải pháp ${index}`,
    }));
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: [{ tags: [{}, {}] }] });
      if (path.includes('shortlisted=true')) return json({ data: [] });
      if (path.includes('pageSize=1&') || path.endsWith('pageSize=1')) return json({ data: [], pagination: { total: 150 } });
      const page = Number(/[?&]page=(\d+)/.exec(path)?.[1] ?? 1);
      const start = (page - 1) * 100;
      return json({ data: many.slice(start, start + 100), pagination: { total: 150, totalPages: 2 } });
    }));
    renderScreen();
    expect(await screen.findAllByRole('link', { name: /^Chi tiết:/ }, { timeout: 3000 })).toHaveLength(150);
    expect(screen.getByText('150 giải pháp')).toBeTruthy();
  });

  it('đổi view lưu localStorage', async () => {
    stubApi(() => json({ data: mockSolutions, pagination: { total: 8 } }));
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));
    expect(window.localStorage.getItem('aih.libraryView')).toBe('list');
  });

  it('badge trên thẻ dùng chung bộ lọc với URL và giữ các điều kiện khác', async () => {
    const solution = mockSolutions[0];
    const alternate = solution.techType === 'hybrid' ? 'software' : 'hybrid';
    const otherSolution = { ...solution, id: 'alternate-solution', title: 'Giải pháp khác', techType: alternate };
    const base = { search: 'Huế', sort: 'oldest', domain: solution.domain, tags: 'camera' };
    url.search = new URLSearchParams(base).toString();
    const fetchList = vi.fn(async (path: string) => {
      const params = new URL(path, window.location.origin).searchParams;
      if (path.startsWith('/api/tags') || params.has('shortlisted')) return json({ data: [] });
      const selectedTech = params.get('techType')?.split(',');
      const data = [solution, otherSolution].filter((item) => !selectedTech || selectedTech.includes(item.techType));
      return json({ data, pagination: { total: data.length } });
    });
    vi.stubGlobal('fetch', fetchList);
    const rendered = renderScreen();
    const card = async (title = solution.title) =>
      within((await screen.findByRole('link', { name: `Chi tiết: ${title}` })).closest('li')!);
    expect((await card()).getByRole('button', { name: solution.domain, pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));
    for (const [key, label] of [
      ['feasibility', FEASIBILITY[solution.feasibility].label],
      ['techType', TECH_LABEL[solution.techType]],
      ['status', STATUS[solution.status].label],
    ] as const) {
      fireEvent.click((await card()).getByRole('button', { name: label, pressed: false }));
      expect((await card()).getByRole('button', { name: label, pressed: true })).toBeTruthy();
      expect(new URLSearchParams(window.location.search).get(key)).toBe(solution[key]);
    }
    expect(screen.queryByRole('link', { name: `Chi tiết: ${otherSolution.title}` })).toBeNull();
    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc theo Công nghệ' }));
    fireEvent.click(screen.getByRole('option', { name: TECH_LABEL[alternate] }));
    expect(new URLSearchParams(window.location.search).get('techType')).toBe(`${solution.techType},${alternate}`);
    expect((await card(otherSolution.title)).getByRole('button', { name: TECH_LABEL[alternate], pressed: true })).toBeTruthy();
    fireEvent.click((await card()).getByRole('button', { name: TECH_LABEL[solution.techType], pressed: true }));
    expect((await card(otherSolution.title)).getByRole('button', { name: TECH_LABEL[alternate], pressed: true })).toBeTruthy();
    expect(screen.queryByRole('link', { name: `Chi tiết: ${solution.title}` })).toBeNull();
    expect(new URLSearchParams(window.location.search).get('techType')).toBe(alternate);
    expect(fetchList.mock.calls.some(([path]) => {
      const params = new URL(path, window.location.origin).searchParams;
      return params.get('pageSize') === '100' && params.get('techType') === alternate &&
        params.get('status') === solution.status && params.get('feasibility') === solution.feasibility &&
        Object.entries(base).every(([key, value]) => params.get(key) === value);
    })).toBe(true);
    fireEvent.click((await card(otherSolution.title)).getByRole('button', { name: solution.domain, pressed: true }));
    expect((await card(otherSolution.title)).getByRole('button', { name: solution.domain, pressed: false })).toBeTruthy();
    url.search = window.location.search;
    rendered.unmount();
    renderScreen();
    const reloadedCard = await card(otherSolution.title);
    expect(reloadedCard.getByRole('button', { name: STATUS[solution.status].label, pressed: true })).toBeTruthy();
    expect(reloadedCard.getByRole('link', { name: /^Chi tiết:/ }).getAttribute('href')).toContain(window.location.search);
  });

  it('chỉ đặt ảnh cạnh tiêu đề ở dạng danh sách, phần thông tin dưới vẫn dùng cả thẻ', async () => {
    const solution = { ...mockSolutions[0], imageUrl: 'https://example.com/library.jpg', metrics: '95%' };
    stubApi(() => json({ data: [solution], pagination: { total: 1 } }));
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));

    const title = await screen.findByRole('heading', { name: solution.title });
    const image = screen.getByRole('img', { name: solution.title });
    const introduction = title.parentElement?.parentElement;
    const metrics = screen.getByRole('list', { name: 'Chỉ số' });
    const detail = screen.getByRole('link', { name: `Chi tiết: ${solution.title}` });
    expect(introduction?.contains(image)).toBe(true);
    expect(introduction?.contains(metrics)).toBe(false);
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
    expect(await screen.findByText('Không tải được shortlist.')).toBeTruthy();
    expect(screen.getByText('Shortlist').nextElementSibling?.textContent).toBe('—');
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    const bookmark = await screen.findByRole('button', { name: `Shortlist: ${mockSolutions[0].title}`, pressed: true });
    expect((bookmark as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText('Không tải được shortlist.')).toBeNull();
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
