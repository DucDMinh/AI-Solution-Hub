import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PicksProvider, usePicks } from '@/components/layout/picks-provider';
import type { SolutionDTO } from '@aih/contracts';
import { refreshResources } from '@/lib/use-resource';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Lần tải danh sách đầu trả hai bài; lần sau (tải nền) trả theo `refresh`, và PATCH luôn thành công. */
function stubList(refresh: Promise<Response>, items = mockSolutions.slice(0, 2), retry?: Promise<Response>) {
  const listed = { data: items, pagination: { total: items.length, totalPages: 1 } };
  let lists = 0;
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') return json({ data: { ...mockSolutions[0], isRead: true } });
    if (path.startsWith('/api/tags')) return json({ data: [] });
    if (path.includes('shortlisted=true')) return json({ data: [] });
    if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total: 0 } });
    lists += 1;
    if (lists === 1) return json(listed);
    if (lists === 2) return refresh;
    return retry ?? new Promise<Response>(() => undefined);
  }));
}

/** Giữ PicksProvider (nơi lưu thay đổi) và chỉ mount lại LibraryScreen, như khi rời rồi quay lại màn. */
function Harness({ show }: { show: boolean }) {
  return <PicksProvider>{show ? <LibraryScreen variant={window.location.pathname === '/' ? 'home' : 'library'} /> : null}</PicksProvider>;
}

describe('LibraryScreen quay lại từ cache (CR-051)', () => {
  it('bài vừa bấm Đã đọc vẫn ẩn khi mount lại từ cache, trước khi tải nền xong', async () => {
    const refresh = deferred<Response>();
    stubList(refresh.promise);
    const { rerender } = render(<Harness show />);

    fireEvent.click(await screen.findByRole('button', { name: `Đã đọc: ${mockSolutions[0].title}` }));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });

    rerender(<Harness show={false} />);
    rerender(<Harness show />);
    expect(screen.queryByTestId('card-skeleton')).toBeNull();
    expect(screen.queryByRole('button', { name: `Đã đọc: ${mockSolutions[0].title}` })).toBeNull();
    expect(screen.getByRole('button', { name: `Đã đọc: ${mockSolutions[1].title}` })).toBeTruthy();

    await act(async () => refresh.resolve(json({ data: [mockSolutions[1]], pagination: { total: 1, totalPages: 1 } })));
  });

  it('Mới → Lưu trữ → Mới: quay lại hiện ngay từ cache, không skeleton, đúng một GET nền', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: [] });
      if (path.includes('shortlisted=true')) return json({ data: [] });
      if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total: 0 } });
      const items = path.includes('status=archive') ? [mockSolutions[2]] : mockSolutions.slice(0, 2);
      return json({ data: items, pagination: { total: items.length, totalPages: 1 } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const newListGets = () => fetchMock.mock.calls.filter(([path]) => {
      const url = String(path);
      return url.includes('pageSize=10') && url.includes('status=new');
    }).length;

    render(<Harness show />);
    await screen.findByRole('button', { name: `Đã đọc: ${mockSolutions[0].title}` });
    fireEvent.click(screen.getByRole('tab', { name: /Lưu trữ/ }));
    await screen.findByRole('button', { name: `Đã đọc: ${mockSolutions[2].title}` });

    const before = newListGets();
    fireEvent.click(screen.getByRole('tab', { name: /Mới/ }));
    expect(screen.queryByTestId('card-skeleton')).toBeNull();
    expect(screen.getByRole('button', { name: `Đã đọc: ${mockSolutions[0].title}` })).toBeTruthy();
    expect(newListGets() - before).toBe(1);
  });

  it('tải nền sau khi Đã đọc ẩn hết trang lỗi thì hiện Thử lại, không kẹt skeleton', async () => {
    const refresh = deferred<Response>();
    const retry = Promise.resolve(json({ data: [mockSolutions[0]], pagination: { total: 1, totalPages: 1 } }));
    stubList(refresh.promise, [mockSolutions[0]], retry);
    render(<Harness show />);

    fireEvent.click(await screen.findByRole('button', { name: `Đã đọc: ${mockSolutions[0].title}` }));
    expect(screen.getAllByTestId('card-skeleton').length).toBeGreaterThan(0);

    await act(async () => refresh.resolve(json({ error: { message: 'x' } }, 500)));
    expect(await screen.findByText('Không tải được danh sách giải pháp.')).toBeTruthy();
    expect(screen.queryAllByTestId('card-skeleton')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: `Đã đọc: ${mockSolutions[0].title}` })).toBeTruthy();
  });

  it('trang cache đã vượt tổng không đẩy về trang 1; tổng tăng lại thì bấm Trang sau tới được trang 2', async () => {
    let total = 11;
    const titled = (index: number) => ({ ...mockSolutions[0], id: `bulk-${index}`, title: `Bài ${index}` });
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: [] });
      if (path.includes('shortlisted=true')) return json({ data: [] });
      if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total: 0 } });
      const page = Number(/[?&]page=(\d+)/.exec(path)?.[1] ?? 1);
      const items = Array.from({ length: total }, (_, index) => titled(index)).slice((page - 1) * 10, page * 10);
      return json({ data: items, pagination: { total, totalPages: Math.max(1, Math.ceil(total / 10)) } });
    }));
    render(<Harness show />);
    await screen.findByRole('button', { name: 'Đã đọc: Bài 0' });

    // Trang 2 được tải khi tổng còn 10: kết quả rỗng được cache và trang bị clamp về trang 1.
    total = 10;
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await screen.findByRole('button', { name: 'Đã đọc: Bài 0' });

    // Tổng tăng lại; tải nền trang 1 để nút Trang sau bật lại.
    total = 11;
    await act(async () => refreshResources());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Trang sau' }).hasAttribute('disabled')).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByRole('button', { name: 'Đã đọc: Bài 10' })).toBeTruthy();
  });
});

/** Server giả có trạng thái: PATCH ghi vào `stored`, GET lọc theo `read` và `shortlisted` như API thật. */
function stubStatefulServer(stored: SolutionDTO[]) {
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      const id = path.split('/')[3] ?? '';
      const patch = JSON.parse(String(init.body)) as { is_read?: boolean; is_shortlisted?: boolean; feasibility?: SolutionDTO['feasibility'] };
      const target = stored.find((item) => item.id === id)!;
      if (patch.is_read !== undefined) target.isRead = patch.is_read;
      if (patch.is_shortlisted !== undefined) target.isShortlisted = patch.is_shortlisted;
      if (patch.feasibility !== undefined) target.feasibility = patch.feasibility;
      return json({ data: { ...target } });
    }
    if (path.startsWith('/api/tags')) return json({ data: [] });
    const [, query = ''] = path.split('?');
    const params = new URLSearchParams(query);
    const read = params.get('read');
    const matched = stored.filter((item) => {
      if (read !== null && item.isRead !== (read === 'true')) return false;
      return params.get('shortlisted') !== 'true' || item.isShortlisted;
    });
    const size = Number(params.get('pageSize') ?? 10);
    return json({ data: matched.slice(0, size), pagination: { total: matched.length, totalPages: Math.max(1, Math.ceil(matched.length / size)) } });
  }));
}

function ReadCount() {
  return <output aria-label="Số bài đã đọc">{usePicks().readCount}</output>;
}

/** Giữ PicksProvider và số Đã đọc ở sidebar; chỉ mount lại LibraryScreen khi đổi mục, như khi bấm sidebar. */
function ReadCountHarness({ show }: { show: boolean }) {
  return (
    <PicksProvider>
      <ReadCount />
      {show ? <LibraryScreen variant={window.location.pathname === '/' ? 'home' : 'library'} /> : null}
    </PicksProvider>
  );
}

describe('CR-061: bật Shortlist đánh dấu Đã đọc và cache CR-051', () => {
  it('sau bật Shortlist, quay lại Đã đọc: số đúng ngay, bài hiện sau đúng một lượt tải nền, không kẹt trang cache cũ', async () => {
    const [first, second] = mockSolutions;
    const stored = [first!, second!].map((item) => ({ ...item, isRead: false, isShortlisted: false, feasibility: 'pending' as const }));
    stubStatefulServer(stored);
    const { rerender } = render(<ReadCountHarness show />);
    await screen.findByRole('button', { name: `Đã đọc: ${first!.title}` });
    const readNumber = () => screen.getByLabelText('Số bài đã đọc').textContent;
    const goTo = (search: string) => {
      url.search = search;
      rerender(<ReadCountHarness show={false} />);
      window.history.replaceState(null, '', search ? `/solutions?${search}` : '/');
      rerender(<ReadCountHarness show />);
    };

    // Mở Đã đọc trước để trang cache của mục này đang rỗng, rồi quay về Trang chủ.
    goTo('read=1');
    await waitFor(() => expect(screen.queryAllByTestId('card-skeleton')).toHaveLength(0));
    expect(readNumber()).toBe('0');
    goTo('');
    await screen.findByRole('button', { name: `Đã đọc: ${first!.title}` });

    fireEvent.click(screen.getByRole('button', { name: `Danh sách rút gọn: ${first!.title}` }));
    expect(screen.queryByRole('button', { name: `Đã đọc: ${first!.title}` })).toBeNull();
    expect(readNumber()).toBe('1');
    await waitFor(() => expect(stored[0]!.isRead).toBe(true));
    expect(readNumber()).toBe('1');

    goTo('read=1');
    expect(readNumber()).toBe('1');
    expect(await screen.findByRole('button', { name: `Đã đọc: ${first!.title}` })).toBeTruthy();
    expect(readNumber()).toBe('1');
  });
});
