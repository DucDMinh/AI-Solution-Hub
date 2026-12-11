import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';
import { requestPaths, stubTabs } from './library-tabs.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

function renderScreen() {
  return render(
    <PicksProvider>
      <LibraryScreen />
    </PicksProvider>,
  );
}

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
    // Số đếm thẻ theo tab đi qua đúng đường GET /api/tags?read=false&status=… (acceptance 10).
    await waitFor(() => expect(requestPaths(fetchMock)).toContain('/api/tags?read=false&status=new'));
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
    await waitFor(() => expect(requestPaths(fetchMock)).toContain('/api/solutions?page=1&pageSize=10&read=false&status=archive'));
    await waitFor(() => expect(requestPaths(fetchMock)).toContain('/api/tags?read=false&status=archive'));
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
