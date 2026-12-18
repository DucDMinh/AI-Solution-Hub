'use client';

import * as React from 'react';
import { ToastProvider } from '@/components/common/toast-provider';
import { FullViewProvider, useFullViewOpen } from '@/components/detail/full-view-context';
import { AppShell } from '@/components/layout/app-shell';
import { PicksProvider, ShortlistErrorNotice, usePicks } from '@/components/layout/picks-provider';

/** Khi bảng xem đầy đủ mở, cả khung app (sidebar, topbar, nội dung) là nền inert: không focus, không bấm, không ghi URL. */
function Shell({ children }: { children: React.ReactNode }) {
  const { shortlist, portfolio, likedCount, readCount } = usePicks();
  const inert = useFullViewOpen();
  return (
    <div className="contents" inert={inert}>
      <AppShell counts={{ shortlist: shortlist.size, portfolio: portfolio.length, liked: likedCount, read: readCount }}>
        <div className="print:hidden">
          <ShortlistErrorNotice />
        </div>
        {children}
      </AppShell>
    </div>
  );
}

/** `full` là slot `@full`: bảng xem đầy đủ mở từ trong app, nằm ngoài nền inert. */
export default function AppLayout({ children, full }: { children: React.ReactNode; full: React.ReactNode }) {
  return (
    <ToastProvider>
      <PicksProvider>
        <FullViewProvider>
          <Shell>{children}</Shell>
          {full}
        </FullViewProvider>
      </PicksProvider>
    </ToastProvider>
  );
}
