import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';
import { failed, json, stubTabs } from './library-tabs.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

function renderScreen(variant: 'home' | 'library' = 'home') {
  return render(
    <PicksProvider>
      <LibraryScreen variant={variant} />
    </PicksProvider>,
  );
}

const archiveCountFails = (tab: 'new' | 'archive') => (tab === 'archive' ? Promise.resolve(failed()) : undefined);

describe('Số đếm tab kia: lỗi và chưa về không được báo như "đã đọc hết" (CR-050)', () => {
  it('đếm tab kia lỗi: badge hiện "—" và danh sách vẫn hiện', async () => {
    stubTabs({ new: 5, archive: 3 }, { countOverride: archiveCountFails });
    renderScreen();
    const archiveTab = screen.getByRole('tab', { name: /^Lưu trữ/ });
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Mới/ }).textContent).toBe('Mới5'));
    await waitFor(() => expect(archiveTab.textContent).toBe('Lưu trữ—'));
    expect((await screen.findAllByRole('link', { name: /^Xem chi tiết:/ })).length).toBeGreaterThan(0);
  });

  it('tab Mới rỗng, đếm tab kia lỗi: trạng thái trung tính, không số, không báo "đã đọc hết"', async () => {
    stubTabs({ new: 0, archive: 0 }, { readTotal: 3, countOverride: archiveCountFails });
    renderScreen();
    expect(await screen.findByRole('heading', { name: 'Không có giải pháp ở tab này' })).toBeTruthy();
    expect(screen.getByText('Tab Lưu trữ có thể còn giải pháp khớp với điều kiện đang chọn.')).toBeTruthy();
    expect(screen.queryByText('Không còn giải pháp chưa đọc')).toBeNull();
    expect(screen.getByRole('button', { name: 'Sang tab Lưu trữ' })).toBeTruthy();
  });

  it.each([['/', 'home'], ['/solutions', 'library']] as const)('%s: đếm tab kia về chậm hơn danh sách: chưa đủ dữ liệu thì chưa chuyển, số về thì mở Lưu trữ (CR-066)', async (path, variant) => {
    window.history.replaceState(null, '', path);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    stubTabs({ new: 0, archive: 2 }, {
      readTotal: 3,
      countOverride: (tab) => (tab === 'archive'
        ? gate.then(() => json({ data: [], pagination: { total: 2 } }))
        : undefined),
    });
    renderScreen(variant);
    await waitFor(() => expect(screen.queryAllByTestId('card-skeleton').length).toBeGreaterThan(0));
    expect(screen.getByRole('tab', { name: /^Mới/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('Không còn giải pháp chưa đọc')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Không có giải pháp ở tab này' })).toBeNull();
    await act(async () => release());
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Lưu trữ/ }).getAttribute('aria-selected')).toBe('true'));
    expect((await screen.findAllByRole('link', { name: /^Xem chi tiết:/ })).length).toBeGreaterThan(0);
    expect(screen.queryByText('Không còn giải pháp chưa đọc')).toBeNull();
  });

  it('chỉ báo "đã đọc hết" khi cả hai tab đã đếm được đúng 0 bài', async () => {
    stubTabs({ new: 0, archive: 0 }, { readTotal: 3 });
    renderScreen();
    expect(await screen.findByText('Không còn giải pháp chưa đọc')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sang tab Lưu trữ' })).toBeNull();
  });

  it('badge tab đang mở giữ tổng khi chỉ đổi trang (không nháy "—")', async () => {
    const many = Array.from({ length: 25 }, (_, index) => ({ ...mockSolutions[0], id: `s${index}`, title: `Bài ${index}` }));
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags') || path.includes('shortlisted=true')) return json({ data: [] });
      if (path === '/api/solutions?read=true&pageSize=1') return json({ data: [], pagination: { total: 0 } });
      if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total: 25 } });
      const page = Number(/page=(\d+)/.exec(path)?.[1] ?? 1);
      return json({ data: many.slice((page - 1) * 10, page * 10), pagination: { total: 25, totalPages: 3 } });
    }));
    renderScreen();
    const newTab = screen.getByRole('tab', { name: /^Mới/ });
    await waitFor(() => expect(newTab.textContent).toBe('Mới25'));
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(screen.getByText('Trang 2/3')).toBeTruthy());
    expect(newTab.textContent).toBe('Mới25');
  });
});
