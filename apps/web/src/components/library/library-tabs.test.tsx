import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';
import { failed, json, requestPaths, stubTabs } from './library-tabs.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

function renderScreen() {
  return render(
    <PicksProvider>
      <LibraryScreen />
    </PicksProvider>,
  );
}

it('giữ thẻ ở Mới khi cuộn và đợi ghi xong trước khi tải Lưu trữ', async () => {
  vi.stubGlobal('scrollY', 0);
  let top = 20;
  const measureVisibleCard = vi.fn();
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.dataset.scrollSolution === mockSolutions[0].id && top >= 0) measureVisibleCard();
    return new DOMRect(0, this.dataset.scrollSolution ? top : 0, 100, 100);
  });
  const totals = { new: 1, archive: 0 };
  const baseFetch = stubTabs(totals);
  let finishWrite = () => {};
  const write = new Promise<Response>((resolve) => {
    finishWrite = () => {
      totals.new = 0;
      totals.archive = 1;
      resolve(json({ data: { updated: 1 } }));
    };
  });
  const fetchMock = vi.fn((path: string, init?: RequestInit) =>
    path === '/api/solutions/scrolled' ? write : baseFetch(path, init),
  );
  vi.stubGlobal('fetch', fetchMock);
  const { container } = renderScreen();
  await waitFor(() => expect(measureVisibleCard).toHaveBeenCalled());
  top = -101;
  vi.stubGlobal('scrollY', 250);
  fireEvent.scroll(window);
  expect(fetchMock).toHaveBeenCalledWith('/api/solutions/scrolled', expect.objectContaining({
    body: JSON.stringify({ ids: [mockSolutions[0].id] }),
  }));
  expect(container.querySelector('[data-scroll-solution]')).not.toBeNull();
  const archive = screen.getByRole('tab', { name: /^Lưu trữ/ });
  fireEvent.click(archive);
  const archiveList = '/api/solutions?page=1&pageSize=10&read=false&status=archive&home=1';
  expect(requestPaths(baseFetch)).not.toContain(archiveList);
  await act(async () => finishWrite());
  await waitFor(() => expect(archive.textContent).toBe('Lưu trữ1'));
  expect(within(screen.getByRole('tabpanel')).getAllByRole('listitem')).toHaveLength(1);
  expect(requestPaths(baseFetch)).toContain(archiveList);
});

describe('Tab Mới / Lưu trữ trên trang chủ (CR-050)', () => {
  it('tablist đúng ARIA, tab Mới mở mặc định và mỗi tab có số bài', async () => {
    const fetchMock = stubTabs({ new: 5, archive: 3 });
    renderScreen();
    const newTab = screen.getByRole('tab', { name: /^Mới/ });
    const archiveTab = screen.getByRole('tab', { name: /^Lưu trữ/ });
    expect(screen.getByRole('heading', { name: 'Danh sách giải pháp', level: 2 })).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Trạng thái giải pháp' })).toBeTruthy();
    expect(newTab.getAttribute('aria-selected')).toBe('true');
    expect(archiveTab.getAttribute('aria-selected')).toBe('false');
    expect(archiveTab.getAttribute('tabindex')).toBe('-1');
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe('library-tab-new');
    await waitFor(() => expect(newTab.textContent).toBe('Mới5'));
    await waitFor(() => expect(archiveTab.textContent).toBe('Lưu trữ3'));
    await waitFor(() => expect(screen.getByTestId('library-total').textContent).toBe('8'));
    expect(requestPaths(fetchMock)).toContain('/api/tags?read=false&status=new%2Carchive&home=1');
  });

  it('phím mũi tên đổi tab, ghi status=archive lên URL và tải danh sách Lưu trữ', async () => {
    const fetchMock = stubTabs({ new: 5, archive: 3 });
    renderScreen();
    const newTab = screen.getByRole('tab', { name: /^Mới/ });
    const archiveTab = screen.getByRole('tab', { name: /^Lưu trữ/ });
    fireEvent.keyDown(newTab, { key: 'ArrowRight' });
    expect(archiveTab.getAttribute('aria-selected')).toBe('true');
    expect(window.location.search).toBe('?status=archive');
    expect(document.activeElement).toBe(archiveTab);
    await waitFor(() => expect(requestPaths(fetchMock)).toContain('/api/solutions?page=1&pageSize=10&read=false&status=archive&home=1'));
    expect(requestPaths(fetchMock).filter((path) => path.startsWith('/api/tags?read=false'))).toEqual(['/api/tags?read=false&status=new%2Carchive&home=1']);
  });

  it('pill tổng dùng cả hai tab, giữ bộ lọc và chỉ đếm một lần khi đổi tab', async () => {
    url.search = 'search=cam&domain=tourism&updatedFrom=2026-01-01&sort=oldest';
    window.history.replaceState(null, '', `/?${url.search}`);
    const fetchMock = stubTabs({ new: 2, archive: 1 });
    renderScreen();
    const toolbarCountPath = '/api/solutions?search=cam&domain=tourism&updatedFrom=2026-01-01&page=1&pageSize=1&read=false&status=new%2Carchive&home=1';
    const newTab = screen.getByRole('tab', { name: /^Mới/ });
    const archiveTab = screen.getByRole('tab', { name: /^Lưu trữ/ });
    await waitFor(() => expect(screen.getByTestId('library-total').textContent).toBe('3'));
    expect(newTab.textContent).toBe('Mới2');
    expect(archiveTab.textContent).toBe('Lưu trữ1');
    fireEvent.click(archiveTab);
    await waitFor(() => expect(requestPaths(fetchMock)).toContain(
      '/api/solutions?search=cam&sort=oldest&domain=tourism&updatedFrom=2026-01-01&page=1&pageSize=10&read=false&status=archive&home=1',
    ));
    expect(requestPaths(fetchMock).filter((path) => path === toolbarCountPath)).toHaveLength(1);
    expect(screen.getByTestId('library-total').textContent).toBe('3');
    expect(newTab.textContent).toBe('Mới2');
    expect(archiveTab.textContent).toBe('Lưu trữ1');
  });

  it('pill tổng không dùng số của riêng một tab khi request tổng gộp lỗi', async () => {
    stubTabs({ new: 2, archive: 1 }, { combinedCountOverride: async () => failed() });
    renderScreen();
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Mới/ }).textContent).toBe('Mới2'));
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).textContent).toBe('Lưu trữ1'));
    expect(screen.getByTestId('library-total').textContent).toBe('—');
  });

  it('tab Mới rỗng mà Lưu trữ còn bài: chỉ sang tab kia, không báo "Không còn giải pháp chưa đọc"', async () => {
    stubTabs({ new: 0, archive: 2 }, { readTotal: 3 });
    renderScreen();
    expect(await screen.findByRole('heading', { name: 'Không có giải pháp ở tab này' })).toBeTruthy();
    expect(screen.getByText('Tab Lưu trữ có 2 giải pháp khớp với điều kiện đang chọn.')).toBeTruthy();
    expect(screen.queryByText('Không còn giải pháp chưa đọc')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sang tab Lưu trữ' }));
    expect(window.location.search).toBe('?status=archive');
    expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('mở ?status=archive thì tab Lưu trữ được chọn khi tải lại', async () => {
    url.search = 'status=archive';
    window.history.replaceState(null, '', '/?status=archive');
    stubTabs({ new: 5, archive: 3 });
    renderScreen();
    expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /^Mới/ }).getAttribute('aria-selected')).toBe('false');
  });

  it('Back/Forward đổi tab theo URL, không giữ tab cũ', async () => {
    stubTabs({ new: 5, archive: 3 });
    const { rerender } = renderScreen();
    const screenNow = () => (
      <PicksProvider>
        <LibraryScreen />
      </PicksProvider>
    );
    fireEvent.click(screen.getByRole('tab', { name: /^Lưu trữ/ }));
    expect(window.location.search).toBe('?status=archive');
    // Next đồng bộ useSearchParams với URL sau replaceState; giả lập lại bước này rồi Back về trang chủ.
    url.search = 'status=archive';
    rerender(screenNow());
    window.history.replaceState(null, '', '/');
    url.search = '';
    rerender(screenNow());
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Mới/ }).getAttribute('aria-selected')).toBe('true'));
    // Forward về Lưu trữ.
    window.history.replaceState(null, '', '/?status=archive');
    url.search = 'status=archive';
    rerender(screenNow());
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).getAttribute('aria-selected')).toBe('true'));
  });

  it('bật Đã đọc làm mới số đếm của tab kia', async () => {
    const totals = { new: 1, archive: 3 };
    stubTabs(totals, { onPatch: () => { totals.archive = 4; } });
    renderScreen();
    const archiveTab = screen.getByRole('tab', { name: /^Lưu trữ/ });
    await waitFor(() => expect(archiveTab.textContent).toBe('Lưu trữ3'));
    fireEvent.click(await screen.findByRole('button', { name: `Đã đọc: ${mockSolutions[0].title}` }));
    await waitFor(() => expect(archiveTab.textContent).toBe('Lưu trữ4'));
  });
});
