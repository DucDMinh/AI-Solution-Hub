import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { EvaluationPatch, SolutionDTO } from '@aih/contracts';
import { DetailScreen } from '@/components/detail/detail-screen';
import { EvaluationPanel } from '@/components/detail/evaluation-panel';
import { openFilterRow } from '@/components/library/library-filter-row.fixture';
import { LibraryScreen } from '@/components/library/library-screen';
import { mockSolutions } from '@/lib/solutions-fixture';
import { refreshResources } from '@/lib/use-resource';
import { PicksProvider, ShortlistErrorNotice, usePicks } from './picks-provider';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  url.search = '';
  window.history.replaceState(null, '', '/');
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const first = { ...mockSolutions[0], isLiked: false };
const second = { ...mockSolutions[1], isLiked: false };

function LikeProbe() {
  const picks = usePicks();
  return (
    <>
      <span data-testid="liked">{picks.likedCount ?? 'chưa có'}</span>
      <button type="button" onClick={() => picks.toggleLike(first)}>Thích A</button>
      <button type="button" onClick={() => picks.toggleLike(second)}>Thích B</button>
    </>
  );
}

/** Mỗi PATCH và mỗi GET đếm Đã thích được giữ lại để test quyết định thứ tự trả về. */
function stubApi() {
  const saves = new Map<string, Deferred<Response>>();
  const gets: Deferred<Response>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      const save = deferred<Response>();
      saves.set(path.split('/')[3] ?? '', save);
      return save.promise;
    }
    if (path.startsWith('/api/solutions?liked=true')) {
      const get = deferred<Response>();
      gets.push(get);
      return get.promise;
    }
    if (path.includes('shortlisted=true')) return json({ data: [] });
    return json({ data: [], pagination: { total: 0 } });
  }));
  return { saves, gets };
}

const count = (total: number) => json({ data: [], pagination: { total } });
const ok = (solution: typeof first) => json({ data: { ...solution, isLiked: true } });
const liked = () => screen.getByTestId('liked').textContent;

async function mount(gets: Deferred<Response>[]) {
  render(<PicksProvider><LikeProbe /></PicksProvider>);
  await waitFor(() => expect(gets).toHaveLength(1));
  await act(async () => gets[0]?.resolve(count(5)));
  await screen.findByText('5');
}

async function answer(saves: Map<string, Deferred<Response>>, id: string, response: Response) {
  await waitFor(() => expect(saves.has(id)).toBe(true));
  await act(async () => saves.get(id)?.resolve(response));
}

describe('PicksProvider: số Đã thích đổi ngay khi lưu', () => {
  it('+1 ngay khi đang lưu, lưu xong giữ số mới trong lúc tải lại', async () => {
    const { saves, gets } = stubApi();
    await mount(gets);

    fireEvent.click(screen.getByRole('button', { name: 'Thích A' }));
    expect(liked()).toBe('6');

    await answer(saves, first.id, ok(first));
    expect(liked()).toBe('6');

    await waitFor(() => expect(gets).toHaveLength(2));
    await act(async () => gets[1]?.resolve(count(6)));
    expect(liked()).toBe('6');
  });

  it('lưu lỗi thì số về số cũ', async () => {
    const { saves, gets } = stubApi();
    await mount(gets);

    fireEvent.click(screen.getByRole('button', { name: 'Thích A' }));
    expect(liked()).toBe('6');

    await answer(saves, first.id, json({ error: { message: 'x' } }, 500));
    await waitFor(() => expect(liked()).toBe('5'));
  });

  it('chuỗi A: hai lần lưu liên tiếp, GET tải lại đã gồm lần B trước khi PATCH B về; số cuối đúng', async () => {
    const { saves, gets } = stubApi();
    await mount(gets);

    fireEvent.click(screen.getByRole('button', { name: 'Thích A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thích B' }));
    expect(liked()).toBe('7');

    await answer(saves, first.id, ok(first));
    await waitFor(() => expect(gets).toHaveLength(2));
    await act(async () => gets[1]?.resolve(count(7)));

    await answer(saves, second.id, ok(second));
    await waitFor(() => expect(gets).toHaveLength(3));
    await act(async () => gets[2]?.resolve(count(7)));
    await waitFor(() => expect(liked()).toBe('7'));
    expect(liked()).toBe('7');
  });

  it('chuỗi B: tải nền (refreshResources) khi PATCH còn treo rồi lưu xong; số cuối đúng', async () => {
    const { saves, gets } = stubApi();
    await mount(gets);

    fireEvent.click(screen.getByRole('button', { name: 'Thích A' }));
    expect(liked()).toBe('6');

    act(() => refreshResources());
    await waitFor(() => expect(gets).toHaveLength(2));
    await act(async () => gets[1]?.resolve(count(6)));

    await answer(saves, first.id, ok(first));
    await waitFor(() => expect(gets).toHaveLength(3));
    await act(async () => gets[2]?.resolve(count(6)));
    await waitFor(() => expect(liked()).toBe('6'));
    expect(liked()).toBe('6');
  });
});

const plain = { ...mockSolutions[0], id: 'plain', isShortlisted: false, feasibility: 'pending' as const, isLiked: false, isRead: false, internalNote: undefined };

/** Hai thao tác lưu từ Chi tiết và một nút Shortlist đầu trang, đếm kết quả để test biết khi nào xong. */
function SaveProbe() {
  const picks = usePicks();
  const [outcome, setOutcome] = React.useState('');
  const save = (patch: EvaluationPatch) => () => {
    picks.saveEvaluation(plain.id, patch).then(() => setOutcome('ok'), () => setOutcome('lỗi'));
  };
  return (
    <>
      <span data-testid="rev">{picks.pickRevisions.isShortlisted}</span>
      <span data-testid="shortlisted">{picks.shortlist.size}</span>
      <span data-testid="outcome">{outcome}</span>
      <button type="button" onClick={save({ feasibility: 'feasible', is_shortlisted: true })}>Lưu Khả thi</button>
      <button type="button" onClick={save({ internal_note: 'ghi chú' })}>Lưu ghi chú</button>
      <button type="button" onClick={() => picks.toggleShortlist(plain)}>Bật Shortlist</button>
    </>
  );
}

function stubSave({ rejectPatch = false } = {}) {
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method !== 'PATCH') return path.includes('shortlisted=true') ? json({ data: [] }) : json({ data: [], pagination: { total: 0 } });
    if (rejectPatch) return json({ error: { code: 'INTERNAL', message: 'Lỗi lưu' } }, 500);
    const patch = JSON.parse(String(init.body)) as EvaluationPatch;
    return json({ data: { ...plain, feasibility: patch.feasibility ?? plain.feasibility, isShortlisted: patch.is_shortlisted ?? plain.isShortlisted } });
  }));
}

describe('PicksProvider: lưu đánh giá ở Chi tiết đổi revision và số Shortlist (CR-056)', () => {
  const rev = () => screen.getByTestId('rev').textContent;
  const shortlisted = () => screen.getByTestId('shortlisted').textContent;
  const outcome = () => screen.getByTestId('outcome').textContent;
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('lưu đổi khả thi: revision Shortlist +1 và số sidebar đổi ngay', async () => {
    stubSave();
    render(<PicksProvider><SaveProbe /></PicksProvider>);
    click('Lưu Khả thi');
    await waitFor(() => expect(outcome()).toBe('ok'));
    expect(rev()).toBe('1');
    expect(shortlisted()).toBe('1');
  });

  it('chỉ sửa ghi chú không đổi revision', async () => {
    stubSave();
    render(<PicksProvider><SaveProbe /></PicksProvider>);
    click('Lưu ghi chú');
    await waitFor(() => expect(outcome()).toBe('ok'));
    expect(rev()).toBe('0');
    expect(shortlisted()).toBe('0');
  });

  it('bật Shortlist từ nút đầu trang chỉ tăng revision đúng 1 lần', async () => {
    stubSave();
    render(<PicksProvider><SaveProbe /></PicksProvider>);
    click('Bật Shortlist');
    await waitFor(() => expect(rev()).toBe('1'));
    expect(shortlisted()).toBe('1');
  });

  it('lưu lỗi: revision và số sidebar giữ nguyên', async () => {
    stubSave({ rejectPatch: true });
    render(<PicksProvider><SaveProbe /></PicksProvider>);
    click('Lưu Khả thi');
    await waitFor(() => expect(outcome()).toBe('lỗi'));
    expect(rev()).toBe('0');
    expect(shortlisted()).toBe('0');
  });
});

const rowA = { ...mockSolutions[0], id: 'A', title: 'Giải pháp A', feasibility: 'pending' as const, isShortlisted: false, isLiked: false, isRead: false, internalNote: undefined };
const rowB = { ...mockSolutions[1], id: 'B', title: 'Giải pháp B', feasibility: 'feasible' as const, isShortlisted: true, isLiked: false, isRead: false };
const rowC = { ...mockSolutions[2], id: 'C', title: 'Giải pháp C', feasibility: 'feasible' as const, isShortlisted: false, isLiked: false, isRead: false };

/** Máy chủ giả giữ 3 bài. Danh sách và đếm lọc tính từ cùng dữ liệu; PATCH ghi vào đó. */
function stubLibrary() {
  const db = new Map<string, SolutionDTO>([rowA, rowB, rowC].map((row) => [row.id, { ...row }]));
  // `match` giữ đúng một request khớp; `release` trả về phản hồi tính trên dữ liệu lúc đó.
  const hold: { match: ((path: string) => boolean) | null; release: () => void } = { match: null, release: () => {} };
  const matching = (params: URLSearchParams) => [...db.values()].filter((row) => {
    const feasibility = params.get('feasibility');
    if (feasibility && !feasibility.split(',').includes(row.feasibility)) return false;
    const flags = { shortlisted: row.isShortlisted, liked: row.isLiked, read: row.isRead };
    return Object.entries(flags).every(([key, actual]) => {
      const wanted = params.get(key);
      if (wanted !== 'true' && wanted !== 'false') return true;
      return String(actual) === wanted;
    });
  });
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    const [pathname, search = ''] = path.split('?');
    if (init?.method === 'PATCH') {
      const id = pathname.split('/')[3] ?? '';
      const patch = JSON.parse(String(init.body)) as EvaluationPatch;
      const row = db.get(id)!;
      db.set(id, { ...row, feasibility: patch.feasibility ?? row.feasibility, isShortlisted: patch.is_shortlisted ?? row.isShortlisted });
      return json({ data: db.get(id) });
    }
    if (pathname.startsWith('/api/tags')) return json({ data: [] });
    if (pathname !== '/api/solutions') return json({ data: db.get(pathname.split('/')[3] ?? ''), previousId: null, nextId: null });
    const respond = () => {
      const rows = matching(new URLSearchParams(search));
      return json({ data: rows, pagination: { total: rows.length } });
    };
    if (hold.match?.(path)) {
      hold.match = null;
      return new Promise<Response>((resolve) => { hold.release = () => resolve(respond()); });
    }
    return respond();
  }));
  return { db, hold };
}

/** Mở menu Khả thi rồi chờ số trên tuỳ chọn Khả thi khớp `expected`; menu được đóng lại sau đó. */
async function expectFeasibleCount(expected: string) {
  openFilterRow();
  const trigger = screen.getByRole('combobox', { name: /^Lọc theo Khả thi/ });
  fireEvent.click(trigger);
  await waitFor(() => expect(feasibleCount()).toBe(expected));
  fireEvent.click(trigger);
}

function feasibleCount(): string | null {
  const option = screen.queryByRole('option', { name: 'Khả thi' });
  const describedBy = option?.getAttribute('aria-describedby');
  return describedBy ? document.getElementById(describedBy)?.textContent ?? null : null;
}

function Shell() {
  const picks = usePicks();
  const [view, setView] = React.useState<'library' | 'detail'>('library');
  return (
    <>
      <span data-testid="shortlisted">{picks.shortlist.size}</span>
      <button type="button" onClick={() => setView('detail')}>Mở bài A</button>
      <button type="button" onClick={() => setView('library')}>Mở Thư viện</button>
      {view === 'library' ? (
        <>
          <ShortlistErrorNotice />
          <LibraryScreen variant={window.location.pathname === '/' ? 'home' : 'library'} />
        </>
      ) : (
        <DetailScreen id="A" query="" />
      )}
    </>
  );
}

describe('PicksProvider: quay lại Thư viện sau lưu ở Chi tiết (CR-056)', () => {
  it('số đếm Khả thi và sidebar không lấy cache cũ, đếm lại từ request mới', async () => {
    const { hold } = stubLibrary();
    render(<PicksProvider><Shell /></PicksProvider>);
    await expectFeasibleCount('2');

    fireEvent.click(screen.getByRole('button', { name: 'Mở bài A' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Khả thi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    await screen.findByText('Đã lưu đánh giá.');
    expect(screen.getByTestId('shortlisted').textContent).toBe('2');

    hold.match = (path) => path.startsWith('/api/solutions?feasibility=feasible&page=1&pageSize=1');
    fireEvent.click(screen.getByRole('button', { name: 'Mở Thư viện' }));
    openFilterRow();
    const trigger = screen.getByRole('combobox', { name: /^Lọc theo Khả thi/ });
    fireEvent.click(trigger);
    screen.getByRole('option', { name: 'Khả thi' });
    expect(feasibleCount()).not.toBe('2');

    act(() => hold.release());
    await waitFor(() => expect(feasibleCount()).toBe('3'));
    expect(screen.getByTestId('shortlisted').textContent).toBe('2');
  });

  it('Danh sách rút gọn sau lưu Khả thi ở Chi tiết hiện bài mới từ request mới, không lấy danh sách cache cũ', async () => {
    const { hold } = stubLibrary();
    url.search = 'shortlisted=1';
    window.history.replaceState(null, '', '/solutions?shortlisted=1');
    render(<PicksProvider><Shell /></PicksProvider>);
    await screen.findByText(rowB.title);
    expect(screen.queryByText(rowA.title)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Mở bài A' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Khả thi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    await screen.findByText('Đã lưu đánh giá.');

    // Giữ đúng request danh sách của lần mở Thư viện kế tiếp (không tính đếm và danh sách sidebar pageSize=100).
    hold.match = (path) => path.includes('shortlisted=true') && !/pageSize=(1|100)(&|$)/.test(path);
    fireEvent.click(screen.getByRole('button', { name: 'Mở Thư viện' }));
    // Bài mới chỉ có trong request đang giữ; trước khi request trả về thì chưa được hiện.
    expect(screen.queryByText(rowA.title)).toBeNull();

    act(() => hold.release());
    expect(await screen.findByText(rowA.title)).toBeTruthy();
    expect(screen.getByText(rowB.title)).toBeTruthy();
  });
});

/** Số Đã đọc: GET `read=true` đếm được giữ lại để test quyết định thời điểm server trả về. */
function stubReadCount() {
  const save = deferred<Response>();
  const reads: Deferred<Response>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') return save.promise;
    if (path.startsWith('/api/solutions?read=true')) {
      const get = deferred<Response>();
      reads.push(get);
      return get.promise;
    }
    if (path.includes('shortlisted=true')) return json({ data: [] });
    return json({ data: [], pagination: { total: 0 } });
  }));
  return { save, reads };
}

const unreadRow = { ...mockSolutions[0], id: 'unread', isShortlisted: false, feasibility: 'pending' as const, isLiked: false, isRead: false, internalNote: undefined };
const readRow = { ...unreadRow, id: 'read', isRead: true };

function ReadProbe({ row }: { row: SolutionDTO }) {
  const picks = usePicks();
  return (
    <>
      <span data-testid="read">{picks.readCount ?? 'chưa có'}</span>
      <button type="button" onClick={() => picks.toggleShortlist(row)}>Bật Shortlist</button>
    </>
  );
}

function PanelProbe({ row }: { row: SolutionDTO }) {
  const picks = usePicks();
  return (
    <>
      <span data-testid="read">{picks.readCount ?? 'chưa có'}</span>
      <EvaluationPanel solution={row} />
    </>
  );
}

async function mountWithReadCount(view: React.ReactElement, reads: Deferred<Response>[]) {
  render(<PicksProvider>{view}</PicksProvider>);
  await waitFor(() => expect(reads).toHaveLength(1));
  await act(async () => reads[0]?.resolve(json({ data: [], pagination: { total: 5 } })));
  expect(screen.getByTestId('read').textContent).toBe('5');
}

describe('PicksProvider: bật Shortlist cũng đánh dấu Đã đọc (CR-061)', () => {
  const read = () => screen.getByTestId('read').textContent;
  const savedRow = (row: SolutionDTO) => json({ data: { ...row, isShortlisted: true, feasibility: 'feasible', isRead: true } });

  it('bài chưa đọc: số Đã đọc +1 ngay, lưu xong không nháy ngược và giữ số khi tải lại', async () => {
    const { save, reads } = stubReadCount();
    await mountWithReadCount(<ReadProbe row={unreadRow} />, reads);

    fireEvent.click(screen.getByRole('button', { name: 'Bật Shortlist' }));
    expect(read()).toBe('6');

    await act(async () => save.resolve(savedRow(unreadRow)));
    expect(read()).toBe('6');
    await waitFor(() => expect(reads).toHaveLength(2));
    await act(async () => reads[1]?.resolve(json({ data: [], pagination: { total: 6 } })));
    expect(read()).toBe('6');
  });

  it('bài đã đọc sẵn: bật Shortlist không đổi số Đã đọc và không tải lại số', async () => {
    const { save, reads } = stubReadCount();
    await mountWithReadCount(<ReadProbe row={readRow} />, reads);

    fireEvent.click(screen.getByRole('button', { name: 'Bật Shortlist' }));
    expect(read()).toBe('5');
    await act(async () => save.resolve(savedRow(readRow)));
    expect(read()).toBe('5');
    expect(reads).toHaveLength(1);
  });

  it('lưu lỗi: số Đã đọc hoàn lại về số cũ', async () => {
    const { save, reads } = stubReadCount();
    await mountWithReadCount(<ReadProbe row={unreadRow} />, reads);

    fireEvent.click(screen.getByRole('button', { name: 'Bật Shortlist' }));
    expect(read()).toBe('6');
    await act(async () => save.resolve(json({ error: { code: 'INTERNAL', message: 'Lỗi lưu' } }, 500)));
    await waitFor(() => expect(read()).toBe('5'));
  });
});

describe('PicksProvider: lưu form Khả thi ở Chi tiết cập nhật số Đã đọc (CR-061, 6b)', () => {
  const read = () => screen.getByTestId('read').textContent;

  it('bài chưa đọc: số Đã đọc tăng sau khi tải lại, không cần tải lại trang', async () => {
    const { save, reads } = stubReadCount();
    await mountWithReadCount(<PanelProbe row={unreadRow} />, reads);

    fireEvent.click(screen.getByRole('radio', { name: 'Khả thi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    await act(async () => save.resolve(json({ data: { ...unreadRow, feasibility: 'feasible', isShortlisted: true, isRead: true } })));
    await waitFor(() => expect(reads).toHaveLength(2));
    await act(async () => reads[1]?.resolve(json({ data: [], pagination: { total: 6 } })));
    expect(read()).toBe('6');
  });

  it('lưu lỗi: số Đã đọc giữ nguyên và không tải lại số', async () => {
    const { save, reads } = stubReadCount();
    await mountWithReadCount(<PanelProbe row={unreadRow} />, reads);

    fireEvent.click(screen.getByRole('radio', { name: 'Khả thi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    await act(async () => save.resolve(json({ error: { code: 'INTERNAL', message: 'Lỗi lưu' } }, 500)));
    await screen.findByRole('alert');
    expect(read()).toBe('5');
    expect(reads).toHaveLength(1);
  });

  it('bài đã đọc sẵn: lưu Khả thi không đổi số Đã đọc sau khi tải lại', async () => {
    const { save, reads } = stubReadCount();
    await mountWithReadCount(<PanelProbe row={readRow} />, reads);

    fireEvent.click(screen.getByRole('radio', { name: 'Khả thi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    await act(async () => save.resolve(json({ data: { ...readRow, feasibility: 'feasible', isShortlisted: true, isRead: true } })));
    await waitFor(() => expect(reads).toHaveLength(2));
    await act(async () => reads[1]?.resolve(json({ data: [], pagination: { total: 5 } })));
    expect(read()).toBe('5');
  });
});
