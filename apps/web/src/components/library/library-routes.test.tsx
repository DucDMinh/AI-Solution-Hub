import * as React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/(app)/page';
import LibraryPage from '@/app/(app)/solutions/page';
import { ToastProvider } from '@/components/common/toast-provider';
import { AppShell } from '@/components/layout/app-shell';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';
import { openFilterRow } from './library-filter-row.fixture';

// CR-068: Home (`/`) và Thư viện (`/solutions`) là hai route; link cũ `/?cờ` được redirect (xem next-redirects.test).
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
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  navigation.search = '';
  navigation.push.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Như Next: mỗi route là một page riêng nên đổi pathname thì màn được mount lại (key theo pathname).
function app() {
  const { pathname } = window.location;
  return (
    <ToastProvider>
      <PicksProvider>
        <AppShell>
          <LibraryScreen key={pathname} variant={pathname === '/' ? 'home' : 'library'} />
        </AppShell>
      </PicksProvider>
    </ToastProvider>
  );
}

/** Mở `href` rồi để `router.push` đổi URL và render lại như router thật. */
function open(href: string) {
  window.history.pushState(null, '', href);
  navigation.search = window.location.search.slice(1);
  const mounted = render(app());
  /** Next đồng bộ useSearchParams theo URL sau pushState/replaceState rồi render lại. */
  const sync = () => {
    navigation.search = window.location.search.slice(1);
    mounted.rerender(app());
  };
  navigation.push.mockImplementation((next: string) => {
    window.history.pushState(null, '', next);
    sync();
  });
  return {
    sync,
    /** Back/Forward của trình duyệt. */
    history(next: string) {
      window.history.replaceState(null, '', next);
      sync();
    },
  };
}

function stubLibrary() {
  const fetchMock = vi.fn(async (path: string) => {
    const params = new URL(path, 'http://localhost').searchParams;
    // Bài trả về khớp cờ đang lọc như server thật, nếu không danh sách ẩn nó (CR-057).
    const solution = {
      ...mockSolutions[0],
      isLiked: params.get('liked') === 'true',
      isShortlisted: params.get('shortlisted') === 'true',
      isRead: params.get('read') === 'true',
    };
    return new Response(JSON.stringify({
      data: path.startsWith('/api/solutions?') ? [solution] : [],
      pagination: { total: 1, totalPages: 1 },
    }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const listRequests = (fetchMock: ReturnType<typeof stubLibrary>) => fetchMock.mock.calls
  .map(([path]) => String(path))
  // Chỉ request của danh sách (10 bài/trang), bỏ request đếm và danh sách rút gọn của PicksProvider.
  .filter((path) => path.startsWith('/api/solutions?') && new URL(path, 'http://localhost').searchParams.get('pageSize') === '10');
const selectedLinks = () => screen.getAllByRole('link')
  .filter((link) => link.getAttribute('aria-current') === 'page')
  .map((link) => link.getAttribute('href'));
const searchbox = () => screen.getByRole('searchbox', { name: 'Tìm giải pháp' }) as HTMLInputElement;
const submitSearch = (value: string) => {
  fireEvent.change(searchbox(), { target: { value } });
  fireEvent.submit(screen.getByRole('search'));
};
const shortlistButton = () => screen.getByRole('button', { name: /^Chỉ mục đã chọn/ });

describe('route truyền biến thể cho LibraryScreen (CR-068)', () => {
  it.each([['/', HomePage, 'home'], ['/solutions', LibraryPage, 'library']] as const)('%s', (_path, Page, variant) => {
    const suspense = Page() as React.ReactElement<{ children: React.ReactElement<{ variant: string }> }>;
    expect(suspense.props.children.type).toBe(LibraryScreen);
    expect(suspense.props.children.props.variant).toBe(variant);
  });
});

describe('link cũ sau redirect hiện đúng danh sách và đúng mục sidebar (CR-068)', () => {
  it.each([
    ['/solutions?shortlisted=1', 'shortlisted=true', '/solutions?shortlisted=1'],
    ['/solutions?liked=1', 'liked=true', '/solutions?liked=1'],
    ['/solutions?read=true', 'read=true', '/solutions?read=1'],
    ['/solutions?read=1&liked=1&shortlisted=true&search=a', 'read=true', '/solutions?read=1'],
  ])('%s', async (url, apiFlag, current) => {
    const fetchMock = stubLibrary();
    open(url);
    await waitFor(() => expect(listRequests(fetchMock).at(-1)).toContain(apiFlag));
    expect(selectedLinks()).toEqual([current]);
    expect(screen.queryByRole('tablist')).toBeNull();
  });
});

describe('Home và Thư viện không cờ (CR-068, CR-054)', () => {
  it.each(['/', '/solutions'])('%s: cùng request danh sách, tab Mới/Lưu trữ và đúng mục sidebar', async (path) => {
    const fetchMock = stubLibrary();
    open(path);
    await waitFor(() => expect(listRequests(fetchMock)).toContain('/api/solutions?page=1&pageSize=10&read=false&status=new&home=1'));
    expect(screen.getByRole('tab', { name: /^Mới/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /^Lưu trữ/ })).toBeTruthy();
    expect(selectedLinks()).toEqual([path]);
    fireEvent.click(screen.getByRole('tab', { name: /^Lưu trữ/ }));
    expect(`${window.location.pathname}${window.location.search}`).toBe(`${path}?status=archive`);
  });

  it('hai màn dùng chung bộ lọc đã nhớ và mỗi link sidebar mở đúng màn của nó', () => {
    stubLibrary();
    open('/');
    submitSearch('camera');
    fireEvent.click(screen.getByRole('link', { name: 'Thư viện giải pháp' }));
    expect(`${window.location.pathname}${window.location.search}`).toBe('/solutions?search=camera');
    expect(searchbox().value).toBe('camera');

    submitSearch('robot');
    fireEvent.click(screen.getByRole('link', { name: 'Home' }));
    expect(`${window.location.pathname}${window.location.search}`).toBe('/?search=robot');
    expect(searchbox().value).toBe('robot');
  });

  it.each([['/', 'Home'], ['/solutions', 'Thư viện giải pháp']])('%s: bấm lại mục đang mở không điều hướng', (path, name) => {
    stubLibrary();
    open(path);
    submitSearch('camera');
    fireEvent.click(screen.getByRole('link', { name }));
    expect(navigation.push).not.toHaveBeenCalled();
    expect(`${window.location.pathname}${window.location.search}`).toBe(`${path}?search=camera`);
  });
});

describe('Home không bao giờ ghi URL có cờ danh sách (CR-068)', () => {
  it('"Đã chọn" điều hướng sang Thư viện, giữ sort và bộ lọc đã nhớ; Back về Home khôi phục', async () => {
    const fetchMock = stubLibrary();
    window.sessionStorage.setItem('aih.libraryFilters.shortlisted', '?search=kho&shortlisted=1');
    const written: string[] = [];
    const replaceState = window.history.replaceState.bind(window.history);
    vi.spyOn(window.history, 'replaceState').mockImplementation((state, unused, url) => {
      written.push(String(url));
      replaceState(state, unused, url);
    });
    const page = open('/?sort=oldest');
    openFilterRow();
    fireEvent.click(shortlistButton());

    expect(navigation.push).toHaveBeenCalledWith('/solutions?search=kho&sort=oldest&shortlisted=1');
    expect(written.filter((url) => url.startsWith('/?') && /shortlisted|liked|read/.test(url))).toEqual([]);
    expect(screen.getByRole('button', { name: /về Thư viện/ }).textContent).toContain('Về Thư viện');

    page.history('/?sort=oldest');
    await waitFor(() => expect(listRequests(fetchMock).at(-1)).toBe('/api/solutions?sort=oldest&page=1&pageSize=10&read=false&status=new&home=1'));
    expect(searchbox().value).toBe('');
    expect(selectedLinks()).toEqual(['/']);

    page.history('/solutions?search=kho&sort=oldest&shortlisted=1');
    expect(searchbox().value).toBe('kho');
    expect(selectedLinks()).toEqual(['/solutions?shortlisted=1']);
  });

  it('ở Thư viện, "Về Thư viện" đổi tại chỗ về /solutions, không push', () => {
    stubLibrary();
    const page = open('/solutions?shortlisted=1');
    fireEvent.click(screen.getByRole('button', { name: /về Thư viện/ }));
    expect(`${window.location.pathname}${window.location.search}`).toBe('/solutions');
    page.sync();
    fireEvent.click(shortlistButton());
    expect(`${window.location.pathname}${window.location.search}`).toBe('/solutions?shortlisted=1');
    expect(navigation.push).not.toHaveBeenCalled();
  });
});

describe('nền phía sau /solutions/[id] không đụng URL (CR-068)', () => {
  it.each(['home', 'library'] as const)('%s: khởi tạo từ tham số nhưng không ghi URL, không nhớ bộ lọc', async (variant) => {
    const fetchMock = stubLibrary();
    window.history.replaceState(null, '', '/solutions/s1?search=camera&page=1');
    navigation.search = window.location.search.slice(1);
    render(<PicksProvider><LibraryScreen variant={variant} /></PicksProvider>);
    await waitFor(() => expect(listRequests(fetchMock).at(-1)).toContain('search=camera'));
    expect(searchbox().value).toBe('camera');
    submitSearch('robot');
    expect(`${window.location.pathname}${window.location.search}`).toBe('/solutions/s1?search=camera&page=1');
    expect(window.sessionStorage.getItem('aih.libraryFilters.home')).toBeNull();
  });
});
