import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PicksProvider, ShortlistErrorNotice } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const renderScreen = () =>
  render(
    <PicksProvider>
      <ShortlistErrorNotice />
      <LibraryScreen />
    </PicksProvider>,
  );

/** Trả đúng `pageSize` bài cho một trang; request `pageSize=1` là đếm filter. `total` 60, mặc định 10 → 6 trang. */
function stubPaged(total: number) {
  const many = Array.from({ length: total }, (_, index) => ({
    ...mockSolutions[index % mockSolutions.length],
    id: `bulk-${index}`,
    title: `Giải pháp ${index}`,
  }));
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    if (path.startsWith('/api/tags')) return json({ data: [{ tags: [{}, {}] }] });
    if (path.includes('shortlisted=true')) return json({ data: [] });
    if (/pageSize=1(&|$)/.test(path)) return json({ data: [], pagination: { total } });
    const page = Number(/[?&]page=(\d+)/.exec(path)?.[1] ?? 1);
    const pageSize = Number(/[?&]pageSize=(\d+)/.exec(path)?.[1] ?? 10);
    const start = (page - 1) * pageSize;
    return json({ data: many.slice(start, start + pageSize), pagination: { total, totalPages: Math.ceil(total / pageSize) } });
  }));
}

/** jsdom không triển khai `scrollTo` — mỗi test tự spy để kiểm tra có/không cuộn. */
const spyScroll = () => vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

describe('LibraryScreen cuộn lên đầu khi đổi trang', () => {
  it('bấm "Trang sau" → cuộn lên đầu trang', async () => {
    stubPaged(60);
    const scrollTo = spyScroll();
    renderScreen();
    expect(await screen.findByText('Trang 1/6', {}, { timeout: 3000 })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(screen.getByText('Trang 2/6')).toBeTruthy());
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it('bấm "Trang trước" → cuộn lên đầu trang', async () => {
    stubPaged(60);
    openAtPage2();
    const scrollTo = spyScroll();
    renderScreen();
    expect(await screen.findByText('Trang 2/6', {}, { timeout: 3000 })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    await waitFor(() => expect(screen.getByText('Trang 1/6')).toBeTruthy());
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it('?page=999 bị clamp về trang cuối → không cuộn', async () => {
    stubPaged(60);
    url.search = 'page=999';
    const scrollTo = spyScroll();
    renderScreen();
    expect(await screen.findByText('Trang 6/6', {}, { timeout: 3000 })).toBeTruthy();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('đổi "Số bài/trang" → không cuộn (giữ focus ở bộ chọn)', async () => {
    stubPaged(60);
    const scrollTo = spyScroll();
    renderScreen();
    expect(await screen.findByText('Trang 1/6', {}, { timeout: 3000 })).toBeTruthy();

    fireEvent.click(screen.getByRole('combobox', { name: 'Số bài/trang' }));
    fireEvent.click(screen.getByRole('option', { name: '5' }));
    await waitFor(() => expect(screen.getByText('Trang 1/12')).toBeTruthy());
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

/** URL có `page=2` trước khi mount (không đụng mock `useSearchParams` ngoài `url.search`). */
function openAtPage2() {
  url.search = 'page=2';
  window.history.replaceState(null, '', '/?page=2');
}
