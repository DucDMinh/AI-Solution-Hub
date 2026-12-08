'use client';

import * as React from 'react';
import Link from 'next/link';
import { Menu, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type SyncState = 'idle' | 'ok' | 'running' | 'fail';

const SYNC: Record<SyncState, { text: string; dot: string }> = {
  idle: { text: 'Chưa bật đồng bộ', dot: 'bg-line-strong' },
  ok: { text: 'Đã đồng bộ', dot: 'bg-[var(--success-ink)]' },
  running: { text: 'Đang đồng bộ', dot: 'bg-[var(--warn-ink)]' },
  fail: { text: 'Đồng bộ thất bại', dot: 'bg-[var(--danger-ink)]' },
};

/** Luôn có text: không truyền đạt trạng thái chỉ bằng màu. */
export function SyncSummary({ state }: { state: SyncState }) {
  return (
    <p className="flex items-center gap-2 text-xs text-ink-muted">
      <span aria-hidden="true" className={cn('size-2 rounded-[var(--radius-pill)]', SYNC[state].dot)} />
      {SYNC[state].text}
    </p>
  );
}

interface TopbarProps {
  title: string;
  menuOpen: boolean;
  onMenu: () => void;
  menuRef: React.Ref<HTMLButtonElement>;
  syncState: SyncState;
}

export function Topbar({ title, menuOpen, onMenu, menuRef, syncState }: TopbarProps) {
  return (
    <header className="sticky top-0 z-[var(--z-topbar)] flex min-h-[68px] flex-wrap items-center gap-3 border-b border-line bg-surface-raised/90 px-4 backdrop-blur-md lg:px-8">
      <Button
        ref={menuRef}
        size="icon"
        variant="ghost"
        aria-label="Mở điều hướng"
        aria-expanded={menuOpen}
        aria-controls="sidebar"
        onClick={onMenu}
        className="lg:hidden"
      >
        <Menu aria-hidden="true" className="size-5" />
      </Button>
      <p className="min-w-0 flex-1 truncate text-sm">
        <span className="hidden text-ink-muted sm:inline">Không gian làm việc › </span>
        <span className="font-semibold">{title}</span>
      </p>
      <SyncSummary state={syncState} />
      <Link
        href="/account"
        aria-label="Tài khoản"
        className="flex size-11 items-center justify-center rounded-[var(--radius-md)] hover:bg-muted"
      >
        <UserRound aria-hidden="true" className="size-5" />
      </Link>
    </header>
  );
}
