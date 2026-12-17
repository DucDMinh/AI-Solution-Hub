import * as React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/common/toast-provider';
import { AppShell } from '@/components/layout/app-shell';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { librarySectionHref } from '@/lib/library-section-filters';
import { LibraryScreen } from './library-screen';

const navigation = vi.hoisted(() => ({ search: '', push: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
  useRouter: () => ({ push: navigation.push }),
}));
vi.mock('next/link', () => ({
  default: ({ href, onNavigate, ...props }: React.ComponentProps<'a'> & {
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a {...props} href={href} onClick={(event) => {
      event.preventDefault();
      let intercepted = false;
      onNavigate?.({ preventDefault: () => { intercepted = true; } });
      if (!intercepted) navigation.push(href);
    }} />
  ),
}));

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  navigation.search = '';
  navigation.push.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Như Next: `/` và `/solutions` là hai page nên đổi pathname thì màn mount lại.
const app = () => {
  const { pathname } = window.location;
  const screenNode = <LibraryScreen key={pathname} variant={pathname === '/' ? 'home' : 'library'} />;
  return <ToastProvider><PicksProvider><AppShell>{screenNode}</AppShell></PicksProvider></ToastProvider>;
};
const currentSearch = () => (screen.getByRole('searchbox', { name: 'Tìm giải pháp' }) as HTMLInputElement).value;

function setUrl(href: string) {
  window.history.pushState(null, '', href);
  navigation.search = window.location.search.slice(1);
}

function stubLibrary(total = 1) {
  const fetchMock = vi.fn(async (path: string) => {
    // Bài trả về khớp cờ đang lọc như server thật, nếu không Thư viện ẩn nó (CR-057).
    const params = new URL(path, window.location.origin).searchParams;
    const solution = {
      ...mockSolutions[0],
      isLiked: params.get('liked') === 'true',
      isShortlisted: params.get('shortlisted') === 'true',
      isRead: params.get('read') === 'true',
      feasibility: params.get('feasibility') ?? mockSolutions[0].feasibility,
    };
    return new Response(JSON.stringify({
      data: path.startsWith('/api/solutions?') && total ? [solution] : [],
      pagination: { total, totalPages: Math.ceil(total / 10) },
    }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

it('sidebar restores each section in the target request and direct links keep their own query', async () => {
  const fetchMock = stubLibrary(40);
  const sections = [
    { name: 'Thư viện giải pháp', flag: '', filter: 'search=home&domain=tourism&updatedFrom=2026-01-01', term: 'home' },
    { name: 'Danh sách rút gọn', flag: 'shortlisted=1', filter: 'search=short&shortlisted=1&techType=hybrid', term: 'short' },
    { name: 'Đã thích', flag: 'liked=1', filter: 'search=like&liked=1&tags=camera', term: 'like' },
    { name: 'Đã đọc', flag: 'read=1', filter: 'search=read&read=1&feasibility=pending', term: 'read' },
  ];
  const mounted = render(app());
  const go = (href: string) => {
    setUrl(href);
    mounted.rerender(app());
  };
  navigation.push.mockImplementation(go);

  for (const section of sections) {
    go(`/solutions?${section.filter}`);
    expect(currentSearch()).toBe(section.term);
  }

  // Mount again on the bare Đã đọc URL. The explicit URL applies but the prior filters survive.
  mounted.unmount();
  setUrl('/solutions?read=1&sort=oldest&page=2&pageSize=15');
  const reloaded = render(app());
  navigation.push.mockImplementation((href: string) => {
    setUrl(href);
    reloaded.rerender(app());
  });
  expect(currentSearch()).toBe('');
  const readLink = screen.getByRole('link', { name: 'Đã đọc' });
  expect(readLink.getAttribute('aria-current')).toBe('page');
  fireEvent.click(readLink);
  expect(currentSearch()).toBe('read');
  expect(window.location.search).toBe('?search=read&sort=oldest&feasibility=pending&read=1&pageSize=15');
  navigation.push.mockClear();
  fireEvent.click(readLink);
  expect(navigation.push).not.toHaveBeenCalled();

  for (const section of sections) {
    fireEvent.click(screen.getByRole('link', { name: section.name }));
    expect(currentSearch()).toBe(section.term);
    expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual(
      Object.fromEntries(new URLSearchParams(section.filter)),
    );
    const matchingQueries = fetchMock.mock.calls.map(([path]) => new URL(path, window.location.origin).searchParams)
      .filter((params) => params.get('pageSize') === '10' && params.get('search') === section.term);
    expect(matchingQueries.length).toBeGreaterThan(0);
    const flag = section.flag.split('=')[0];
    expect(matchingQueries.every((params) => params.get(flag || 'read') === (flag ? 'true' : 'false'))).toBe(true);
  }
});

it('toolbar and empty results clear optional conditions while keeping the primary section', async () => {
  stubLibrary(0);
  setUrl('/solutions?read=true&shortlisted=1&domain=tourism');
  render(app());
  expect(screen.queryByRole('button', { name: 'Bỏ điều kiện Đã đọc' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Bỏ điều kiện Danh sách rút gọn/ }));
  expect(window.location.search).toBe('?domain=tourism&read=1');

  fireEvent.click(await screen.findByRole('button', { name: 'Xoá bộ lọc' }));
  expect(window.location.search).toBe('?read=1');
  expect(librarySectionHref('read')).toBe('/solutions?read=1');

  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'other' } });
  fireEvent.submit(screen.getByRole('search'));
  await waitFor(() => expect(librarySectionHref('read')).toBe('/solutions?search=other&read=1'));
  fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
  expect(window.location.search).toBe('?read=1');
  expect(librarySectionHref('read')).toBe('/solutions?read=1');
});

it('ignores wrong-section saved data and falls back when storage is blocked', () => {
  window.sessionStorage.setItem('aih.libraryFilters.liked', '?read=1&liked=1&search=unexpected');
  expect(librarySectionHref('liked')).toBe('/solutions?liked=1');
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(librarySectionHref('read')).toBe('/solutions?read=1');
});
