import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { SolutionDTO } from '@aih/contracts';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider, usePicks } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';
import { openFilterRow } from './library-filter-row.fixture';

// CR-057: thẻ rời danh sách ngay khi không còn khớp điều kiện lọc, API để sau.
const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

type Picks = ReturnType<typeof usePicks>;
type PatchBody = { is_liked?: boolean; is_read?: boolean; is_shortlisted?: boolean; feasibility?: SolutionDTO['feasibility'] };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Bài trên server: mặc định chưa thích, chưa đọc, chưa rút gọn, còn Cần xem xét. */
function row(index: number, patch: Partial<SolutionDTO> = {}): SolutionDTO {
  return {
    ...mockSolutions[0], id: `row-${index}`, title: `Bài ${index}`, status: 'new', isArchived: false,
    isRead: false, isLiked: false, isShortlisted: false, feasibility: 'pending', ...patch,
  };
}

/** Lọc đúng như server: chỉ trả bài khớp mọi tham số có trong URL. */
function matchesServer(item: SolutionDTO, params: URLSearchParams): boolean {
  const read = params.get('read');
  if (read !== null && item.isRead !== (read === 'true')) return false;
  if (params.get('liked') === 'true' && !item.isLiked) return false;
  if (params.get('shortlisted') === 'true' && !item.isShortlisted) return false;
  const feasibility = params.get('feasibility');
  if (feasibility && !feasibility.split(',').includes(item.feasibility)) return false;
  const status = params.get('status');
  return !status || status.split(',').includes(item.status);
}

/** API giả có trạng thái: PATCH xếp hàng, chờ `settle` mới trả về (để kiểm tra lúc PATCH còn treo). */
function fakeApi(seed: SolutionDTO[]) {
  const rows = seed.map((item) => ({ ...item }));
  const calls: string[] = [];
  const queued: Array<(outcome: 'ok' | 'fail') => void> = [];
  const flags = { failLists: false, holdLists: false };
  const patchBodies: PatchBody[] = [];

  function queuePatch(path: string, patch: PatchBody) {
    const id = decodeURIComponent(path.split('/')[3]);
    return new Promise<Response>((resolve) => {
      queued.push((outcome) => {
        if (outcome === 'fail') {
          resolve(json({ error: { code: 'INTERNAL', message: 'x' } }, 500));
          return;
        }
        const target = rows.find((item) => item.id === id)!;
        if (patch.is_liked !== undefined) target.isLiked = patch.is_liked;
        if (patch.is_read !== undefined) target.isRead = patch.is_read;
        if (patch.is_shortlisted !== undefined) target.isShortlisted = patch.is_shortlisted;
        if (patch.feasibility !== undefined) target.feasibility = patch.feasibility;
        resolve(json({ data: { ...target } }));
      });
    });
  }

  const fetch = vi.fn(async (path: string, init?: RequestInit): Promise<Response> => {
    calls.push(path);
    if (path.startsWith('/api/tags')) return json({ data: [] });
    if (init?.method === 'PATCH') {
      const patch = JSON.parse(String(init.body)) as PatchBody;
      patchBodies.push(patch);
      return queuePatch(path, patch);
    }
    const params = new URL(path, 'http://localhost').searchParams;
    const size = Number(params.get('pageSize') ?? 10);
    if (size === 10 && flags.failLists) return json({ error: { code: 'INTERNAL', message: 'x' } }, 500);
    if (size === 10 && flags.holdLists) return new Promise<Response>(() => undefined);
    const matched = rows.filter((item) => matchesServer(item, params));
    const page = Number(params.get('page') ?? 1);
    return json({
      data: matched.slice((page - 1) * size, page * size),
      pagination: { total: matched.length, totalPages: Math.max(1, Math.ceil(matched.length / size)) },
    });
  });

  const settle = async (outcome: 'ok' | 'fail') => {
    await waitFor(() => expect(queued.length).toBeGreaterThan(0));
    queued.shift()!(outcome);
  };
  return { fetch, calls, flags, patchBodies, settle, pending: () => queued.length };
}

let latest: Picks | undefined;
const captureLatest = (picks: Picks) => { latest = picks; };

function Capture() {
  const picks = usePicks();
  captureLatest(picks);
  return <output aria-label="Số bài đã thích">{picks.likedCount}</output>;
}

function Shell({ show }: { show: boolean }) {
  const variant = window.location.pathname === '/' ? 'home' : 'library';
  return (
    <ToastProvider>
      <PicksProvider>
        <Capture />
        {show ? <LibraryScreen variant={variant} /> : null}
      </PicksProvider>
    </ToastProvider>
  );
}

/** Có cờ danh sách thì là Thư viện (CR-068), còn lại mặc định là Home. */
function mountAt(search: string, seed: SolutionDTO[], path = /(shortlisted|liked|read)=/.test(search) ? '/solutions' : '/') {
  url.search = search;
  window.history.replaceState(null, '', search ? `${path}?${search}` : path);
  const api = fakeApi(seed);
  vi.stubGlobal('fetch', api.fetch);
  const view = render(<Shell show />);
  return { api, view };
}

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  window.localStorage.clear();
  window.sessionStorage.clear();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const link = (title: string) => screen.queryByRole('link', { name: `Xem chi tiết: ${title}` });
const likeButton = (title: string) => screen.findByRole<HTMLButtonElement>('button', { name: `Thích: ${title}` });
const bookmarkButton = (title: string) => screen.findByRole<HTMLButtonElement>('button', { name: `Danh sách rút gọn: ${title}` });
/** Chỉ các GET danh sách (pageSize=10), không tính đếm (pageSize=1) và Shortlist (pageSize=100). */
const listCalls = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((path) => path.startsWith('/api/solutions?') && new URL(path, 'http://localhost').searchParams.get('pageSize') === '10');

describe('Thư viện gỡ thẻ ngay khi không còn khớp (CR-057)', () => {
  it('repro 1: bỏ Thích ở /?liked=1 rời ngay khi PATCH còn treo, tải lại sau khi lưu', async () => {
    const { api } = mountAt('liked=1', [row(1, { isLiked: true })]);
    const like = await likeButton('Bài 1');
    await waitFor(() => expect(screen.getByLabelText('Số bài đã thích').textContent).toBe('1'));
    const before = listCalls(api).length;

    fireEvent.click(like);
    expect(link('Bài 1')).toBeNull();
    expect(api.pending()).toBe(1);

    await act(() => api.settle('ok'));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
    expect(link('Bài 1')).toBeNull();
    expect(screen.getByLabelText('Số bài đã thích').textContent).toBe('0');
  });

  it('repro 2: bỏ Danh sách rút gọn ở /?shortlisted=1 rời ngay, tải lại sau khi lưu', async () => {
    const { api } = mountAt('shortlisted=1', [row(1, { isShortlisted: true, feasibility: 'feasible' })]);
    const bookmark = await bookmarkButton('Bài 1');
    const before = listCalls(api).length;

    fireEvent.click(bookmark);
    expect(link('Bài 1')).toBeNull();

    await act(() => api.settle('ok'));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
    expect(link('Bài 1')).toBeNull();
  });

  it('repro 3: bật Danh sách rút gọn ở /?feasibility=pending rời ngay (bài thành feasible), tải lại sau khi lưu', async () => {
    const { api } = mountAt('feasibility=pending', [row(1)]);
    const bookmark = await bookmarkButton('Bài 1');
    const before = listCalls(api).length;

    fireEvent.click(bookmark);
    expect(link('Bài 1')).toBeNull();

    await act(() => api.settle('ok'));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
    expect(link('Bài 1')).toBeNull();
  });

  it('repro 4: bỏ Danh sách rút gọn ở /?feasibility=feasible rời ngay (bài thành pending), tải lại sau khi lưu', async () => {
    const { api } = mountAt('feasibility=feasible', [row(1, { isShortlisted: true, feasibility: 'feasible' })]);
    const bookmark = await bookmarkButton('Bài 1');
    const before = listCalls(api).length;

    fireEvent.click(bookmark);
    expect(link('Bài 1')).toBeNull();
    expect(api.patchBodies).toEqual([{ is_shortlisted: false, feasibility: 'pending' }]);

    await act(() => api.settle('ok'));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
    expect(link('Bài 1')).toBeNull();
  });

  it.each([
    ['thẻ duy nhất của trang', 1, 'shortlisted=1'],
    ['còn thẻ khác trong danh sách', 2, 'feasibility=feasible'],
  ])('lưu form ở Chi tiết (is_shortlisted false) khi PATCH còn treo, quay về Thư viện (%s): đúng 1 GET danh sách mới sau khi lưu', async (_label, count, search) => {
    const seed = Array.from({ length: count }, (_, index) => row(index + 1, { isShortlisted: true, feasibility: 'feasible' }));
    const { api, view } = mountAt(search, seed);
    await screen.findByRole('link', { name: 'Xem chi tiết: Bài 1' });

    const saving = latest!.saveEvaluation('row-1', { is_shortlisted: false, feasibility: 'pending' });
    await waitFor(() => expect(api.pending()).toBe(1));

    view.rerender(<Shell show={false} />);
    const beforeRemount = listCalls(api).length;
    view.rerender(<Shell show />);
    await waitFor(() => expect(listCalls(api)).toHaveLength(beforeRemount + 1));
    expect(link('Bài 1')).not.toBeNull();

    const before = listCalls(api).length;
    await act(() => api.settle('ok'));
    await saving;
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
    expect(link('Bài 1')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('library-total').textContent).toBe(String(count - 1)));
    if (count === 1) expect(await screen.findByText('Không tìm thấy giải pháp phù hợp')).toBeTruthy();
  });

  it('AC3: lọc Khả thi nhiều giá trị: bật Thích thẻ vẫn ở lại; bật Shortlist (đặt Đã đọc) rời Trang chủ ngay, đúng một lượt tải lại sau khi lưu (CR-061)', async () => {
    const { api } = mountAt('feasibility=pending,feasible', [row(1)]);
    fireEvent.click(await likeButton('Bài 1'));
    await act(() => api.settle('ok'));
    expect(link('Bài 1')).not.toBeNull();

    const bookmark = await bookmarkButton('Bài 1');
    const before = listCalls(api).length;
    fireEvent.click(bookmark);
    expect(link('Bài 1')).toBeNull();

    await act(() => api.settle('ok'));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
    expect(link('Bài 1')).toBeNull();
  });

  it('AC4: /?liked=1&shortlisted=1 bỏ Shortlist rời ngay và tải lại danh sách', async () => {
    const { api } = mountAt('liked=1&shortlisted=1', [row(1, { isLiked: true, isShortlisted: true, feasibility: 'feasible' })]);
    const bookmark = await bookmarkButton('Bài 1');
    const before = listCalls(api).length;

    fireEvent.click(bookmark);
    expect(link('Bài 1')).toBeNull();

    await act(() => api.settle('ok'));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
  });

  it('AC4: /?read=1&liked=1 bỏ Thích rời ngay, dù revision Thích không phải revision của mục Đã đọc', async () => {
    const { api } = mountAt('read=1&liked=1', [row(1, { isRead: true, isLiked: true })]);
    const like = await likeButton('Bài 1');
    const before = listCalls(api).length;

    fireEvent.click(like);
    expect(link('Bài 1')).toBeNull();

    await act(() => api.settle('ok'));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
  });

  it('AC5: API lỗi thì bài hiện lại có toast, lỗi một thẻ không hoàn lại thẻ khác', async () => {
    const { api } = mountAt('liked=1', [row(1, { isLiked: true }), row(2, { isLiked: true })]);
    fireEvent.click(await likeButton('Bài 1'));
    fireEvent.click(await likeButton('Bài 2'));
    expect(link('Bài 1')).toBeNull();
    expect(link('Bài 2')).toBeNull();

    await act(() => api.settle('fail'));
    expect(await screen.findByText('Không lưu được trạng thái Thích. Thử lại sau.')).toBeTruthy();
    expect((await likeButton('Bài 1')).getAttribute('aria-pressed')).toBe('true');
    expect(link('Bài 2')).toBeNull();

    await act(() => api.settle('ok'));
    await waitFor(() => expect(link('Bài 2')).toBeNull());
    expect(link('Bài 1')).not.toBeNull();
  });

  it('AC6: tổng không trừ tạm khi PATCH còn treo, sau khi lưu thì tổng tải lại nền', async () => {
    const seed = Array.from({ length: 11 }, (_, index) => row(index + 1, { isLiked: true }));
    const { api } = mountAt('liked=1', seed);
    await waitFor(() => expect(screen.getByTestId('library-total').textContent).toBe('11'));
    const before = listCalls(api).length;

    fireEvent.click(await likeButton('Bài 1'));
    expect(screen.getByTestId('library-total').textContent).toBe('11');

    await act(() => api.settle('ok'));
    await waitFor(() => expect(screen.getByTestId('library-total').textContent).toBe('10'));
    expect(listCalls(api)).toHaveLength(before + 1);
  });

  it('AC7: trang cuối bị ẩn hết thì không báo rỗng và clamp về trang còn bài', async () => {
    const seed = Array.from({ length: 11 }, (_, index) => row(index + 1, { isLiked: true }));
    const { api } = mountAt('liked=1&page=2', seed);
    fireEvent.click(await likeButton('Bài 11'));
    expect(link('Bài 11')).toBeNull();
    expect(screen.queryByText('Không tìm thấy giải pháp phù hợp')).toBeNull();

    await act(() => api.settle('ok'));
    await waitFor(() => expect(link('Bài 1')).not.toBeNull());
    expect(screen.queryByText('Không tìm thấy giải pháp phù hợp')).toBeNull();
  });

  it('AC7: trang bị ẩn hết và lượt tải nền lỗi thì có Thử lại', async () => {
    const seed = Array.from({ length: 11 }, (_, index) => row(index + 1, { isLiked: true }));
    const { api } = mountAt('liked=1&page=2', seed);
    fireEvent.click(await likeButton('Bài 11'));
    api.flags.failLists = true;

    await act(() => api.settle('ok'));
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    api.flags.failLists = false;
    fireEvent.click(retry);
    await waitFor(() => expect(link('Bài 1')).not.toBeNull());
  });

  it('AC8: trang chủ: bật Thích thẻ vẫn ở lại và không tải lại; bật Shortlist làm thẻ rời ngay và đúng một lượt tải lại (CR-061)', async () => {
    const { api } = mountAt('', [row(1)]);
    const like = await likeButton('Bài 1');
    const before = listCalls(api).length;

    fireEvent.click(like);
    await act(() => api.settle('ok'));
    expect(link('Bài 1')).not.toBeNull();
    expect(listCalls(api)).toHaveLength(before);

    fireEvent.click(await bookmarkButton('Bài 1'));
    expect(link('Bài 1')).toBeNull();
    await act(() => api.settle('ok'));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
    expect(link('Bài 1')).toBeNull();
  });

  it('CR-061 AC4: trang chủ bật Shortlist rời thẻ ngay; lưu lỗi thì thẻ hiện lại với nút và Khả thi cũ', async () => {
    const { api } = mountAt('', [row(1)]);
    fireEvent.click(await bookmarkButton('Bài 1'));
    expect(link('Bài 1')).toBeNull();

    await act(() => api.settle('fail'));
    expect(await screen.findByText('Không lưu được danh sách rút gọn. Thử lại sau.')).toBeTruthy();
    expect(link('Bài 1')).not.toBeNull();
    expect((await bookmarkButton('Bài 1')).getAttribute('aria-pressed')).toBe('false');
    expect(link('Bài 1')?.closest('li')?.textContent).toContain('Cần xem xét');
  });

  it.each([
    ['Đã thích', 'liked=1', { isLiked: true }],
    ['Đã đọc', 'read=1', { isRead: true }],
  ])('CR-061 AC5: mục %s, bật Shortlist thẻ vẫn ở lại', async (_label, search, state) => {
    const { api } = mountAt(search, [row(1, state)]);
    fireEvent.click(await bookmarkButton('Bài 1'));
    expect(link('Bài 1')).not.toBeNull();

    await act(() => api.settle('ok'));
    expect(link('Bài 1')).not.toBeNull();
    expect((await bookmarkButton('Bài 1')).getAttribute('aria-pressed')).toBe('true');
  });

  it('CR-061 6c: lưu Khả thi ở Chi tiết (đặt Đã đọc) rồi về Trang chủ: bài không còn trên Trang chủ, không cần tải lại trang', async () => {
    const { api, view } = mountAt('', [row(1)]);
    await screen.findByRole('link', { name: 'Xem chi tiết: Bài 1' });

    const saving = latest!.saveEvaluation('row-1', { feasibility: 'feasible', is_shortlisted: true, is_read: true });
    await waitFor(() => expect(api.pending()).toBe(1));
    view.rerender(<Shell show={false} />);
    await act(() => api.settle('ok'));
    await saving;

    view.rerender(<Shell show />);
    expect(link('Bài 1')).toBeNull();
  });

  it('CR-061 6c: lưu Khả thi ở Chi tiết lỗi thì bài vẫn hiện trên Trang chủ', async () => {
    const { api, view } = mountAt('', [row(1)]);
    await screen.findByRole('link', { name: 'Xem chi tiết: Bài 1' });

    const saving = latest!.saveEvaluation('row-1', { feasibility: 'feasible', is_shortlisted: true, is_read: true }).then(() => 'ok', () => 'lỗi');
    await waitFor(() => expect(api.pending()).toBe(1));
    view.rerender(<Shell show={false} />);
    await act(() => api.settle('fail'));
    expect(await saving).toBe('lỗi');

    view.rerender(<Shell show />);
    expect(link('Bài 1')).not.toBeNull();
  });

  it('AC9: đổi mục chỉ tải danh sách của mục mới, không phát thêm request', async () => {
    const { api } = mountAt('', [row(1, { isLiked: true }), row(2, { isShortlisted: true })], '/solutions');
    await likeButton('Bài 1');
    const before = listCalls(api).length;

    openFilterRow();
    fireEvent.click(screen.getByRole('button', { name: /Chỉ mục đã chọn/ }));
    await waitFor(() => expect(listCalls(api)).toHaveLength(before + 1));
    expect(listCalls(api).slice(before).every((path) => path.includes('shortlisted=true'))).toBe(true);
  });

  it('AC10: quay lại từ Chi tiết, bản cache không hiện lại thẻ đã lưu không còn khớp', async () => {
    const { api, view } = mountAt('feasibility=pending', [row(1)]);
    await screen.findByRole('link', { name: 'Xem chi tiết: Bài 1' });

    const saving = latest!.saveEvaluation('row-1', { feasibility: 'feasible' });
    await act(() => api.settle('ok'));
    await saving;

    view.rerender(<Shell show={false} />);
    api.flags.holdLists = true;
    view.rerender(<Shell show />);
    expect(link('Bài 1')).toBeNull();
  });

  it('AC11: thẻ đang focus rời danh sách thì focus về thanh lọc, không cuộn', async () => {
    const { api } = mountAt('liked=1', [row(1, { isLiked: true })]);
    const like = await likeButton('Bài 1');
    act(() => like.focus());
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');

    fireEvent.click(like);
    await act(() => api.settle('ok'));
    const toolbar = screen.getByRole('region', { name: 'Tìm kiếm và lọc giải pháp' });
    await waitFor(() => expect(document.activeElement).toBe(toolbar));
    const index = focus.mock.contexts.indexOf(toolbar);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(focus.mock.calls[index]).toEqual([{ preventScroll: true }]);
  });

  it('AC11: lưu lỗi thì focus trả về đúng nút Thích', async () => {
    const { api } = mountAt('liked=1', [row(1, { isLiked: true })]);
    const like = await likeButton('Bài 1');
    act(() => like.focus());

    fireEvent.click(like);
    await act(() => api.settle('fail'));
    await screen.findByText('Không lưu được trạng thái Thích. Thử lại sau.');
    const restored = await likeButton('Bài 1');
    await waitFor(() => expect(document.activeElement).toBe(restored));
  });

  it('bấm nhanh hai thẻ: cả hai rời ngay và lưu xong đều đúng', async () => {
    const { api } = mountAt('liked=1', [row(1, { isLiked: true }), row(2, { isLiked: true })]);
    fireEvent.click(await likeButton('Bài 1'));
    fireEvent.click(await likeButton('Bài 2'));
    expect(link('Bài 1')).toBeNull();
    expect(link('Bài 2')).toBeNull();

    await act(() => api.settle('ok'));
    await act(() => api.settle('ok'));
    await screen.findByText('Không tìm thấy giải pháp phù hợp');
    expect(link('Bài 1')).toBeNull();
    expect(link('Bài 2')).toBeNull();
  });
});
