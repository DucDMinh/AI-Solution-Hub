import * as React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider } from '@/components/layout/picks-provider';
import { LibraryScreen } from './library-screen';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  cleanup();
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/**
 * Số "Giải pháp AI" gọi `/api/solutions?pageSize=1` (R-54); ba số còn lại đến từ PicksProvider:
 * danh sách `shortlisted=true&pageSize=100` và hai đếm `liked=true|read=true&pageSize=1`.
 */
function stubTotals(values: { solutions?: number; shortlisted?: string[]; liked?: number; read?: number }) {
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    if (path.startsWith('/api/tags')) return json({ data: [] });
    if (path === '/api/solutions?pageSize=1') return json({ data: [], pagination: { total: values.solutions ?? 0 } });
    if (path === '/api/solutions?shortlisted=true&pageSize=100') {
      return json({ data: (values.shortlisted ?? []).map((id) => ({ id })) });
    }
    if (path === '/api/solutions?liked=true&pageSize=1') return json({ data: [], pagination: { total: values.liked ?? 0 } });
    if (path === '/api/solutions?read=true&pageSize=1') return json({ data: [], pagination: { total: values.read ?? 0 } });
    return json({ data: [], pagination: { total: 0, totalPages: 0 } });
  }));
}

const renderScreen = (variant: 'home' | 'library') => render(
  <ToastProvider>
    <PicksProvider>
      <LibraryScreen variant={variant} />
    </PicksProvider>
  </ToastProvider>,
);

/** Liên kết của một số liệu: accessible name gồm nhãn + số, nên so khớp theo đầu nhãn (tránh link gợi ý "Xem mục Đã đọc"). */
const stat = (label: string) => screen.getByRole('link', { name: new RegExp(`^${label}`) });

it('Home có banner, nút "Khám phá thư viện" và bốn số liệu mở đúng bốn đích (R-54)', async () => {
  stubTotals({ solutions: 12, shortlisted: ['s1', 's2'], liked: 3, read: 4 });
  renderScreen('home');

  expect(screen.getByRole('heading', { level: 1, name: 'AI Solutions Hub' })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Khám phá thư viện/ }).getAttribute('href')).toBe('/solutions');
  // Home không có breadcrumb — đó là đầu của Thư viện.
  expect(screen.queryByRole('navigation', { name: 'Đường dẫn trang' })).toBeNull();

  expect(stat('Giải pháp AI').getAttribute('href')).toBe('/solutions');
  expect(stat('Danh sách rút gọn').getAttribute('href')).toBe('/solutions?shortlisted=1');
  expect(stat('Đã thích').getAttribute('href')).toBe('/solutions?liked=1');
  expect(stat('Đã đọc').getAttribute('href')).toBe('/solutions?read=1');

  await waitFor(() => expect(stat('Giải pháp AI').textContent).toContain('12'));
  await waitFor(() => expect(stat('Danh sách rút gọn').textContent).toContain('2'));
  await waitFor(() => expect(stat('Đã thích').textContent).toContain('3'));
  await waitFor(() => expect(stat('Đã đọc').textContent).toContain('4'));

  // R-54/CR-021: số "Giải pháp AI" chỉ dùng đúng một request pageSize=1 (SWR dedupe), không gọi lặp.
  const totalCalls = vi.mocked(globalThis.fetch).mock.calls.filter(([path]) => path === '/api/solutions?pageSize=1');
  expect(totalCalls).toHaveLength(1);
});

it('Thư viện có breadcrumb và tiêu đề, không có banner hay bốn số liệu (R-54)', async () => {
  stubTotals({ solutions: 12, shortlisted: ['s1'], liked: 3, read: 4 });
  renderScreen('library');

  expect(screen.getByRole('heading', { level: 1, name: 'Thư viện giải pháp' })).toBeTruthy();
  expect(screen.getByRole('navigation', { name: 'Đường dẫn trang' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Khám phá thư viện/ })).toBeNull();
  expect(screen.queryByRole('heading', { level: 1, name: 'AI Solutions Hub' })).toBeNull();
  for (const label of ['Giải pháp AI', 'Đã thích']) {
    expect(screen.queryByRole('link', { name: new RegExp(`^${label}`) })).toBeNull();
  }
  expect(screen.queryByText('Giải pháp AI')).toBeNull();
});

it('bốn số liệu hiện "—" khi còn đang tải, không hiện 0 (R-54)', () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
  renderScreen('home');

  for (const label of ['Giải pháp AI', 'Danh sách rút gọn', 'Đã thích', 'Đã đọc']) {
    expect(stat(label).textContent).toContain('—');
    expect(stat(label).textContent).not.toContain('0');
  }
});

it('số "Giải pháp AI" hiện "—" khi API lỗi, số lấy từ Picks vẫn hiện được (R-54)', async () => {
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    if (path === '/api/solutions?pageSize=1') return json({ error: { code: 'INTERNAL', message: 'x' } }, 500);
    if (path.startsWith('/api/tags')) return json({ data: [] });
    if (path === '/api/solutions?shortlisted=true&pageSize=100') return json({ data: [{ id: 's1' }] });
    return json({ data: [], pagination: { total: 0 } });
  }));
  renderScreen('home');

  await waitFor(() => expect(stat('Giải pháp AI').textContent).toContain('—'));
  await waitFor(() => expect(stat('Danh sách rút gọn').textContent).toContain('1'));
});
