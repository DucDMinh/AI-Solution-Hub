import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';

// CR-066: tab Mới hết bài thì tự mở Lưu trữ, chỉ khi cả hai truy vấn đã tải thành công.
const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  window.localStorage.clear();
  cleanup();
  vi.unstubAllGlobals();
});

let variant: 'home' | 'library' = 'home';

function renderScreen() {
  return render(
    <PicksProvider>
      <LibraryScreen variant={variant} />
    </PicksProvider>,
  );
}

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

interface HomeStub {
  new: number;
  archive: number;
  readTotal?: number;
  /** Giữ request danh sách tab Mới tới khi promise xong, để kiểm tra trạng thái chờ. */
  holdNewList?: () => Promise<void>;
  /** Làm request đếm tab Lưu trữ lỗi. */
  archiveCountFails?: boolean;
  /** Làm request danh sách tab Mới lỗi. */
  newListFails?: boolean;
}

function stubHome(options: HomeStub) {
  const fetchMock = vi.fn(async (path: string) => {
    if (path.startsWith('/api/tags') || path.includes('shortlisted=true')) return json({ data: [] });
    const params = new URL(path, 'http://localhost').searchParams;
    if (params.get('read') === 'true' && params.get('pageSize') === '1') {
      return json({ data: [], pagination: { total: options.readTotal ?? 0 } });
    }
    const status = params.get('status');
    if (params.get('pageSize') === '1' && status === 'new,archive') {
      return json({ data: [], pagination: { total: options.new + options.archive } });
    }
    const tab = status === 'archive' ? 'archive' : 'new';
    if (params.get('pageSize') === '1') {
      if (tab === 'archive' && options.archiveCountFails) return json({ error: { code: 'INTERNAL', message: 'x' } });
      return json({ data: [], pagination: { total: tab === 'archive' ? options.archive : options.new } });
    }
    if (tab === 'new' && options.holdNewList) await options.holdNewList();
    if (tab === 'new' && options.newListFails) return json({ error: { code: 'INTERNAL', message: 'x' } });
    const total = tab === 'archive' ? options.archive : options.new;
    return json({ data: total ? [mockSolutions[0]] : [], pagination: { total, totalPages: Math.ceil(total / 10) } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const newTab = () => screen.getByRole('tab', { name: /^Mới/ });
const archiveTab = () => screen.getByRole('tab', { name: /^Lưu trữ/ });
const selected = (tab: HTMLElement) => tab.getAttribute('aria-selected') === 'true';

describe.each([['/', 'home'], ['/solutions', 'library']] as const)('%s: tự mở Lưu trữ khi tab Mới hết thẻ (CR-066)', (path, screenVariant) => {
  beforeEach(() => {
    variant = screenVariant;
    window.history.replaceState(null, '', path);
  });

  it('Mới 0 bài, Lưu trữ còn bài: chuyển sang Lưu trữ trang 1 và giữ trong URL', async () => {
    stubHome({ new: 0, archive: 2, readTotal: 3 });
    renderScreen();
    await waitFor(() => {
      expect(selected(archiveTab())).toBe(true);
      expect(selected(newTab())).toBe(false);
      expect(window.location.search).toContain('status=archive');
      expect(window.location.search).not.toContain('page=');
    });
  });

  it('cả hai tab hết bài: giữ trạng thái rỗng, không chuyển tab', async () => {
    stubHome({ new: 0, archive: 0, readTotal: 3 });
    renderScreen();
    expect(await screen.findByText('Không còn giải pháp chưa đọc')).toBeTruthy();
    expect(selected(newTab())).toBe(true);
    expect(selected(archiveTab())).toBe(false);
  });

  it('đếm Lưu trữ lỗi: không chuyển vì chưa biết tab kia còn bài hay không', async () => {
    stubHome({ new: 0, archive: 2, readTotal: 3, archiveCountFails: true });
    renderScreen();
    expect(await screen.findByRole('heading', { name: 'Không có giải pháp ở tab này' })).toBeTruthy();
    expect(selected(newTab())).toBe(true);
  });

  it('danh sách Mới tải lỗi: không chuyển, hiện lỗi để thử lại', async () => {
    stubHome({ new: 0, archive: 2, readTotal: 3, newListFails: true });
    renderScreen();
    expect(await screen.findByText('Không tải được danh sách giải pháp.')).toBeTruthy();
    expect(selected(newTab())).toBe(true);
  });

  it('không dựa vào cache cũ: chờ danh sách Mới tải lại xong mới chuyển', async () => {
    stubHome({ new: 0, archive: 0, readTotal: 3 });
    const first = renderScreen();
    await waitFor(() => expect(screen.getByText('Không còn giải pháp chưa đọc')).toBeTruthy());
    first.unmount();
    cleanup();

    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    stubHome({ new: 0, archive: 2, readTotal: 3, holdNewList: () => gate });
    renderScreen();
    await waitFor(() => expect(screen.queryAllByTestId('card-skeleton').length).toBeGreaterThan(0));
    expect(selected(newTab())).toBe(true);
    release();
    await waitFor(() => expect(selected(archiveTab())).toBe(true));
  });

  it('trang vượt phạm vi nhưng tab Mới còn bài: không chuyển', async () => {
    url.search = 'page=9';
    stubHome({ new: 12, archive: 2, readTotal: 3 });
    renderScreen();
    await waitFor(() => expect(screen.getByText(/Trang 1\/2|Trang 2\/2/)).toBeTruthy());
    expect(selected(newTab())).toBe(true);
  });

  it('người dùng quay lại Mới sau khi tự chuyển: giữ Mới với cùng bộ lọc', async () => {
    stubHome({ new: 0, archive: 2, readTotal: 3 });
    renderScreen();
    await waitFor(() => expect(selected(archiveTab())).toBe(true));
    fireEvent.click(newTab());
    await waitFor(() => expect(selected(newTab())).toBe(true));
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).textContent).toBe('Lưu trữ2'));
    expect(selected(newTab())).toBe(true);
    expect(window.location.search).not.toContain('status=archive');
  });

  it('chuyển tab thủ công vẫn hoạt động khi tab Mới còn bài', async () => {
    stubHome({ new: 3, archive: 2, readTotal: 3 });
    renderScreen();
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Mới/ }).textContent).toBe('Mới3'));
    fireEvent.click(archiveTab());
    await waitFor(() => expect(selected(archiveTab())).toBe(true));
    fireEvent.click(newTab());
    await waitFor(() => expect(selected(newTab())).toBe(true));
  });

  it('giải pháp cuối vừa rời Mới sau thao tác lưu: chờ lưu xong rồi mới chuyển Lưu trữ', async () => {
    const last = { ...mockSolutions[0], id: 'last-new', title: 'Bài cuối', status: 'new' as const, isArchived: false, isRead: false };
    const archived = { ...mockSolutions[0], id: 'archived-1', title: 'Bài lưu trữ', status: 'archive' as const, isArchived: true, isRead: false };
    const totals = { new: 1, archive: 1 };
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path.startsWith('/api/tags')) return json({ data: [] });
      if (init?.method === 'PATCH') {
        await gate;
        last.isRead = true;
        totals.new = 0;
        return json({ data: { ...last } });
      }
      const params = new URL(path, 'http://localhost').searchParams;
      if (params.get('liked') === 'true' || params.get('shortlisted') === 'true') return json({ data: [] });
      if (params.get('read') === 'true' && params.get('pageSize') === '1') return json({ data: [], pagination: { total: 1 } });
      const status = params.get('status');
      if (params.get('pageSize') === '1' && status === 'new,archive') {
        return json({ data: [], pagination: { total: totals.new + totals.archive } });
      }
      const tab = status === 'archive' ? 'archive' : 'new';
      if (params.get('pageSize') === '1') return json({ data: [], pagination: { total: totals[tab] } });
      const rows = tab === 'archive' ? [archived] : (totals.new ? [last] : []);
      return json({ data: rows, pagination: { total: totals[tab], totalPages: 1 } });
    }));
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Đã đọc: Bài cuối' }));
    expect(screen.queryByRole('link', { name: 'Xem chi tiết: Bài cuối' })).toBeNull();
    expect(selected(newTab())).toBe(true);
    release();
    await waitFor(() => expect(selected(archiveTab())).toBe(true));
    expect(await screen.findByRole('link', { name: 'Xem chi tiết: Bài lưu trữ' })).toBeTruthy();
  });
});
