'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { MobileDrawer } from './mobile-drawer';
import { OfflineBanner } from './offline-banner';
import { SidebarContent, type NavCounts } from './sidebar';
import { SkipLink } from './skip-link';
import { Topbar, type SyncState } from './topbar';

function screenTitle(pathname: string): string {
  if (pathname.startsWith('/solutions/')) return 'Chi tiết giải pháp';
  if (pathname === '/account') return 'Tài khoản';
  return 'Thư viện giải pháp';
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
  syncState?: SyncState;
}

export function AppShell({ children, counts = {}, syncState = 'idle' }: AppShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useDrawer(pathname);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const sidebar = <SidebarContent pathname={pathname} counts={counts} />;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_minmax(0,1fr)] min-[1440px]:grid-cols-[244px_minmax(0,1fr)]">
      <SkipLink />
      <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-line bg-surface lg:block">{sidebar}</aside>
      <MobileDrawer open={open} onClose={() => setOpen(false)} returnFocusRef={menuRef}>
        {/* Link chỉ đổi query (Shortlist) không đổi pathname, nên đóng drawer ngay khi bấm link. */}
        <div className="contents" onClick={(event) => (event.target as HTMLElement).closest('a') && setOpen(false)}>
          {sidebar}
        </div>
      </MobileDrawer>
      <div className="min-w-0">
        <OfflineBanner />
        <Topbar title={screenTitle(pathname)} menuOpen={open} onMenu={() => setOpen(true)} menuRef={menuRef} syncState={syncState} />
        <main id="main" tabIndex={-1} className="mx-auto max-w-[1728px] px-4 pt-6 pb-14 lg:px-8 xl:px-12">
          {children}
        </main>
      </div>
    </div>
  );
}
