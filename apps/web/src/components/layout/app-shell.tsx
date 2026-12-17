'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { MobileDrawer } from './mobile-drawer';
import { OfflineBanner } from './offline-banner';
import { SidebarContent, type NavCounts } from './sidebar';
import { SkipLink } from './skip-link';
import { SyncStatus } from './sync-status';
import { Topbar } from './topbar';
import { HOME_PATH, isDetailPath } from '@/lib/library-paths';
import { parseLibraryQuery } from '@/lib/library-query';
import { cn } from '@/lib/utils';

const SCREEN_TITLES: Record<string, string> = {
  [HOME_PATH]: 'Home',
  '/portfolio': 'Hồ sơ giải pháp',
  '/analytics': 'Phân tích',
  '/sync': 'Nhật ký đồng bộ',
  '/news': 'Tin tức',
};

function screenTitle(pathname: string): string {
  if (isDetailPath(pathname)) return 'Chi tiết giải pháp';
  return SCREEN_TITLES[pathname] ?? 'Thư viện giải pháp';
}

/** Tách riêng để `useSearchParams` nằm trong Suspense (yêu cầu của Next khi prerender). */
function QuerySidebar({
  pathname,
  counts,
  onCloseNav,
  navCloseRef,
}: {
  pathname: string;
  counts: NavCounts;
  onCloseNav?: () => void;
  navCloseRef?: React.Ref<HTMLButtonElement>;
}) {
  const { shortlisted, liked, read } = parseLibraryQuery(Object.fromEntries(useSearchParams()));
  const router = useRouter();
  return (
    <SidebarContent
      pathname={pathname}
      counts={counts}
      shortlisted={shortlisted === '1'}
      liked={liked === '1'}
      read={read === '1'}
      navigate={router.push}
      onCloseNav={onCloseNav}
      navCloseRef={navCloseRef}
    />
  );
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
  const navCloseRef = React.useRef<HTMLButtonElement>(null);
  const asideRef = React.useRef<HTMLElement>(null);
  // Focus hoán đổi nút: nút cũ unmount trước khi nút mới mount nên không focus được ngay trong handler.
  const pendingFocusRef = React.useRef<'open-button' | 'close-button' | null>(null);

  const toggleNav = () => {
    const active = document.activeElement;
    if (navOpen) {
      // Đóng: chỉ dồn về nút mở topbar khi focus đang trong aside (link, nút đóng…); không cướp focus nơi khác.
      if (active && asideRef.current?.contains(active)) pendingFocusRef.current = 'open-button';
    } else if (active && navToggleRef.current?.contains(active)) {
      // Mở: chỉ kéo focus vào nút đóng khi phát từ nút mở topbar.
      pendingFocusRef.current = 'close-button';
    }
    setNavOpen((value) => !value);
  };

  // Focus sau render: nút thay thế đã mount (và aside đã inert khi đóng) → focus một lần, không lặp.
  React.useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;
    const el = target === 'open-button' ? navToggleRef.current : navCloseRef.current;
    el?.focus();
  }, [navOpen]);

  // Nút đóng chỉ gắn ở bản desktop và chỉ khi mở; fallback Suspense cũng nhận để nút không biến mất lúc tải.
  const desktopNavProps = { onCloseNav: navOpen ? toggleNav : undefined, navCloseRef };
  const desktopSidebar = (
    <React.Suspense fallback={<SidebarContent pathname={pathname} counts={counts} {...desktopNavProps} />}>
      <QuerySidebar pathname={pathname} counts={counts} {...desktopNavProps} />
    </React.Suspense>
  );
  // Bản drawer không bao giờ nhận nút đóng (trùng nút X sẵn có của drawer).
  const drawerSidebar = (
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
        // Visibility: mở thì flip ngay (focus nút đóng phải ăn liền — Chrome giữ `hidden` suốt transition);
        // đóng thì trễ 200ms cho nội dung không biến mất trước khi cột trượt hết. Lưới vẫn animate riêng.
        className={cn(
          // `lg:block` phải là literal ĐỨNG RIÊNG: dính `${` (vd `lg:block${...}`) làm Tailwind bỏ sót class trong build production.
          'sticky top-0 hidden h-dvh overflow-hidden border-line bg-surface lg:block',
          navOpen
            ? 'border-r'
            : 'border-r-0 invisible transition-[visibility] delay-200 motion-reduce:transition-none motion-reduce:delay-0',
        )}
      >
        {/* Wrapper cuộn có chiều rộng cố định: cột lưới co về 0 thì nav không xuống dòng. */}
        <div className="h-dvh w-[232px] min-[1440px]:w-[244px] overflow-y-auto">{desktopSidebar}</div>
      </aside>
      <MobileDrawer open={open} onClose={() => setOpen(false)} returnFocusRef={menuRef}>
        {/* Link chỉ đổi query (Shortlist) không đổi pathname, nên đóng drawer ngay khi bấm link. */}
        <div className="contents" onClick={(event) => (event.target as HTMLElement).closest('a') && setOpen(false)}>
          {drawerSidebar}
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
