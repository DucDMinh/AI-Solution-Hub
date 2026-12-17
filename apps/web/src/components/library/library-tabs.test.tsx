import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';
import { failed, requestPaths, stubTabs } from './library-tabs.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

function renderScreen(variant: 'home' | 'library' = 'home') {
  return render(
    <PicksProvider>
      <LibraryScreen variant={variant} />
    </PicksProvider>,
  );
}

it.each([['/', 'home'], ['/solutions', 'library']] as const)('%s: cuộn tab Mới không gửi request ghi và bài vẫn ở Mới (CR-067)', async (path, variant) => {
  window.history.replaceState(null, '', path);
  vi.stubGlobal('scrollY', 0);
  let top = 20;
  // Mọi phần tử có cùng toạ độ: khi `top` âm, thẻ bị cuộn qua mép trên và là trường hợp CR-064 từng ghi nhận.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, top, 100, 100));
  const fetchMock = stubTabs({ new: 1, archive: 0 });
  renderScreen(variant);
  await waitFor(() => expect(within(screen.getByRole('tabpanel')).getAllByRole('listitem')).toHaveLength(1));
  await waitFor(() => expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).textContent).toBe('Lưu trữ0'));
  top = -101;
  vi.stubGlobal('scrollY', 250);
  fireEvent.scroll(window);
  vi.stubGlobal('scrollY', 900);
  fireEvent.scroll(window);
  expect(requestPaths(fetchMock).filter((path) => path.startsWith('/api/solutions/scrolled'))).toEqual([]);
  expect(fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST')).toEqual([]);
  expect(screen.getByRole('tab', { name: /^Mới/ }).textContent).toBe('Mới1');
  expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).textContent).toBe('Lưu trữ0');
  expect(within(screen.getByRole('tabpanel')).getAllByRole('listitem')).toHaveLength(1);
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

  it('tab Mới rỗng mà Lưu trữ còn bài: quay lại Mới thì chỉ sang tab kia, không báo "Không còn giải pháp chưa đọc"', async () => {
    stubTabs({ new: 0, archive: 2 }, { readTotal: 3 });
    renderScreen();
    // CR-066 tự mở Lưu trữ trước; thông báo dưới đây chỉ đứng yên khi người dùng chủ động quay lại Mới.
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).getAttribute('aria-selected')).toBe('true'));
    fireEvent.click(screen.getByRole('tab', { name: /^Mới/ }));
    expect(await screen.findByRole('heading', { name: 'Không có giải pháp ở tab này' })).toBeTruthy();
    expect(await screen.findByText('Tab Lưu trữ có 2 giải pháp khớp với điều kiện đang chọn.')).toBeTruthy();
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
