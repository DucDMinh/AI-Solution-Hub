'use client';

import * as React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { apiRequest } from '@/lib/api-client';
import { MobileDrawer } from './mobile-drawer';
import { OfflineBanner } from './offline-banner';
import { SidebarContent, type NavCounts } from './sidebar';
import { SkipLink } from './skip-link';
import { Topbar, type SyncState } from './topbar';

const SCREEN_TITLES: Record<string, string> = {
  '/account': 'Tài khoản',
  '/compare': 'So sánh',
  '/portfolio': 'Portfolio',
  '/analytics': 'Phân tích',
  '/sync': 'Nhật ký đồng bộ',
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

const SYNC_STATES: Record<string, SyncState> = { idle: 'idle', running: 'running', success: 'ok', failed: 'fail' };

/** Trạng thái đồng bộ ở topbar (R-16), đọc lại khi đổi màn; lỗi thì giữ giá trị cũ. */
function useSyncState(pathname: string): SyncState {
  const [state, setState] = React.useState<SyncState>('idle');
  React.useEffect(() => {
    let active = true;
    apiRequest<{ status: string }>('/api/sync/status')
      .then((data) => {
        if (active) setState(SYNC_STATES[data?.status] ?? 'idle');
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pathname]);
  return state;
}

interface AppShellProps {
  children: React.ReactNode;
  counts?: NavCounts;
  syncState?: SyncState;
}

export function AppShell({ children, counts = {}, syncState }: AppShellProps) {
  const pathname = usePathname();
  const liveSyncState = useSyncState(pathname);
  const [open, setOpen] = useDrawer(pathname);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const sidebar = (
    <React.Suspense fallback={<SidebarContent pathname={pathname} counts={counts} />}>
      <QuerySidebar pathname={pathname} counts={counts} />
    </React.Suspense>
  );

  return (
    <div data-app-shell className="min-h-dvh lg:grid lg:grid-cols-[232px_minmax(0,1fr)] min-[1440px]:grid-cols-[244px_minmax(0,1fr)]">
      <SkipLink />
      <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-line bg-surface lg:block">{sidebar}</aside>
      <MobileDrawer open={open} onClose={() => setOpen(false)} returnFocusRef={menuRef}>
        {/* Link chỉ đổi query (Shortlist) không đổi pathname, nên đóng drawer ngay khi bấm link. */}
        <div className="contents" onClick={(event) => (event.target as HTMLElement).closest('a') && setOpen(false)}>
          {sidebar}
        </div>
      </MobileDrawer>
      <div className="min-w-0">
        <div className="contents print:hidden">
          <OfflineBanner />
          <Topbar title={screenTitle(pathname)} menuOpen={open} onMenu={() => setOpen(true)} menuRef={menuRef} syncState={syncState ?? liveSyncState} />
        </div>
        <main id="main" tabIndex={-1} className="mx-auto max-w-[1728px] px-4 pt-6 pb-14 lg:px-8 xl:px-12">
          {children}
        </main>
      </div>
    </div>
  );
}
