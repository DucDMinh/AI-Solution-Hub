'use client';

import * as React from 'react';
import { ToastProvider } from '@/components/common/toast-provider';
import { AppShell } from '@/components/layout/app-shell';
import { PicksProvider, ShortlistErrorNotice, usePicks } from '@/components/layout/picks-provider';

function Shell({ children }: { children: React.ReactNode }) {
  const { shortlist, compare, portfolio } = usePicks();
  return (
    <AppShell counts={{ shortlist: shortlist.size, compare: compare.size, portfolio: portfolio.length }}>
      <div className="print:hidden">
        <ShortlistErrorNotice />
      </div>
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <PicksProvider>
        <Shell>{children}</Shell>
      </PicksProvider>
    </ToastProvider>
  );
}
