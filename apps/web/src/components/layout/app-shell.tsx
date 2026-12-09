'use client';

import * as React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { MobileDrawer } from './mobile-drawer';
import { OfflineBanner } from './offline-banner';
import { SidebarContent, type NavCounts } from './sidebar';
import { SkipLink } from './skip-link';
import { SyncStatus } from './sync-status';
import { Topbar } from './topbar';

const SCREEN_TITLES: Record<string, string> = {
  '/portfolio': 'Hồ sơ giải pháp',
  '/analytics': 'Phân tích',
  '/sync': 'Nhật ký đồng bộ',
  '/news': 'Tin tức',
};

function screenTitle(pathname: string): string {
  if (pathname.startsWith('/solutions/')) return 'Chi tiết giải pháp';
  return SCREEN_TITLES[pathname] ?? 'Thư viện giải pháp';
}

/** Tách riêng để `useSearchParams` nằm trong Suspense (yêu cầu của Next khi prerender). */
function QuerySidebar({ pathname, counts }: { pathname: string; counts: NavCounts }) {
  // URL canonical dùng `shortlisted=1`; nhận cả `true` của link cũ.
  const value = useSearchParams().get('shortlisted');
  const shortlisted = value === '1' || value === 'true';
  return <SidebarContent pathname={pathname} counts={counts} shortlisted={shortlisted} />;
}

/** Đóng drawer khi đổi route hoặc khi viewport lên desktop (nút menu biến mất). */
function useDrawer(pathname: string) {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => setOpen(false), [pathname]);
  React.useEffect(() => {
    const desktop = window.matchMedia?.('(min-width: 1024px)');
    const close = () => setOpen(false);
    desktop?.addEventListener('change', close);
    return () => desktop?.removeEventListener('change', close);
  }, []);
  return [open, setOpen] as const;
}

interface AppShellProps {
  children: React.ReactNode;
  counts?: NavCounts;
}

/** Giá trị `--shell-nav` khi sidebar đóng: inline style thắng mọi class media query (232px/244px). */
const NAV_CLOSED_STYLE = { '--shell-nav': '0px' } as React.CSSProperties;

export function AppShell({ children, counts = {} }: AppShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useDrawer(pathname);
  // Trạng thái sidebar desktop: không lưu storage/cookie/URL, không reset theo route — mỗi lần tải là mở.
  const [navOpen, setNavOpen] = React.useState(true);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const navToggleRef = React.useRef<HTMLButtonElement>(null);
  const asideRef = React.useRef<HTMLElement>(null);

  const toggleNav = () => {
    // `inert` lấy focus khỏi aside ngay khi đóng: dồn về nút toggle trước, tránh rơi về body.
    if (navOpen && asideRef.current?.contains(document.activeElement)) {
      navToggleRef.current?.focus();
    }
    setNavOpen((value) => !value);
  };

  const sidebar = (
    <React.Suspense fallback={<SidebarContent pathname={pathname} counts={counts} />}>
      <QuerySidebar pathname={pathname} counts={counts} />
    </React.Suspense>
  );

  return (
    <div
      data-app-shell
      data-sidebar={navOpen ? 'open' : 'closed'}
      style={navOpen ? undefined : NAV_CLOSED_STYLE}
      className="min-h-dvh [--shell-nav:232px] min-[1440px]:[--shell-nav:244px] lg:grid lg:grid-cols-[var(--shell-nav)_minmax(0,1fr)] transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none"
    >
      <SkipLink />
      <aside
        id="sidebar-desktop"
        ref={asideRef}
        inert={!navOpen}
        // `border-r-0` khi đóng: viền 1px của `border-r` vẫn vẽ dù track lưới = 0 → đóng phải là 0px thật.
        className={`sticky top-0 hidden h-dvh overflow-hidden ${navOpen ? 'border-r' : 'border-r-0'} border-line bg-surface lg:block transition-[visibility] duration-200 ease-out motion-reduce:transition-none${navOpen ? '' : ' invisible'}`}
      >
        {/* Wrapper cuộn có chiều rộng cố định: cột lưới co về 0 thì nav không xuống dòng. */}
        <div className="h-dvh w-[232px] min-[1440px]:w-[244px] overflow-y-auto">{sidebar}</div>
      </aside>
      <MobileDrawer open={open} onClose={() => setOpen(false)} returnFocusRef={menuRef}>
        {/* Link chỉ đổi query (Shortlist) không đổi pathname, nên đóng drawer ngay khi bấm link. */}
        <div className="contents" onClick={(event) => (event.target as HTMLElement).closest('a') && setOpen(false)}>
          {sidebar}
        </div>
      </MobileDrawer>
      <div className="min-w-0">
        <div className="contents print:hidden">
          <OfflineBanner />
          <Topbar
            title={screenTitle(pathname)}
            menuOpen={open}
            onMenu={() => setOpen(true)}
            menuRef={menuRef}
            navOpen={navOpen}
            onToggleNav={toggleNav}
            navToggleRef={navToggleRef}
          >
            <SyncStatus pathname={pathname} />
          </Topbar>
        </div>
        <main id="main" tabIndex={-1} className="mx-auto max-w-[1728px] px-4 pt-6 pb-14 lg:px-8 xl:px-12">
          {children}
        </main>
      </div>
    </div>
  );
}
