'use client';

import * as React from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { formatVnDateTime } from '@/components/sync/sync-status-data';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type SyncState = 'loading' | 'unknown' | 'idle' | 'ok' | 'running' | 'fail';

const SYNC: Record<SyncState, { text: string; dot: string }> = {
  loading: { text: 'Đang tải trạng thái đồng bộ', dot: 'bg-line-strong' },
  unknown: { text: 'Không đọc được trạng thái đồng bộ', dot: 'bg-line-strong' },
  idle: { text: 'Chưa đồng bộ lần nào', dot: 'bg-line-strong' },
  ok: { text: 'Đã đồng bộ', dot: 'bg-[var(--success-ink)]' },
  running: { text: 'Đang đồng bộ', dot: 'bg-[var(--warn-ink)]' },
  fail: { text: 'Đồng bộ thất bại', dot: 'bg-[var(--danger-ink)]' },
};

export interface SyncSummaryProps {
  state: SyncState;
  /** Thời điểm của lượt gần nhất (ISO). */
  at?: string | null;
  newAdded?: number;
  /** Lượt gần nhất có nguồn Tin tức lỗi (R-43). */
  newsFailed?: boolean;
}

/** Luôn có text: không truyền đạt trạng thái chỉ bằng màu. Dùng `span` để nhúng được trong nút hoặc đứng tĩnh. */
export function SyncSummary({ state, at, newAdded, newsFailed }: SyncSummaryProps) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-ink-muted">
      <span aria-hidden="true" className={cn('size-2 rounded-[var(--radius-pill)]', SYNC[state].dot)} />
      <span>{SYNC[state].text}</span>
      {at ? <span className="tabular-nums">{formatVnDateTime(at)}</span> : null}
      {at && newAdded !== undefined ? <span className="tabular-nums">{newAdded} mới</span> : null}
      {newsFailed ? <span className="font-semibold text-[var(--danger-ink)]">Tin tức lỗi</span> : null}
    </span>
  );
}

interface TopbarProps {
  title: string;
  menuOpen: boolean;
  onMenu: () => void;
  menuRef: React.Ref<HTMLButtonElement>;
  /** Trạng thái sidebar desktop (≥1024px) — độc lập với drawer mobile. */
  navOpen: boolean;
  onToggleNav: () => void;
  /** Nút toggle desktop: trả focus về đây khi đóng sidebar đang được focus. */
  navToggleRef: React.Ref<HTMLButtonElement>;
  /** Khu đồng bộ ở bên phải. */
  children?: React.ReactNode;
}

export function Topbar({ title, menuOpen, onMenu, menuRef, navOpen, onToggleNav, navToggleRef, children }: TopbarProps) {
  return (
    <header className="sticky top-0 z-[var(--z-topbar)] flex min-h-[68px] flex-wrap items-center gap-3 border-b border-line bg-surface-raised/90 px-4 py-2 backdrop-blur-md lg:px-8">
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
      {/* Hai nút CSS-split: mobile `lg:hidden` chỉ <1024px, desktop `max-lg:hidden lg:inline-flex` chỉ ≥1024px —
          không chồng lấn breakpoint. Dùng media variant để hiển thị/ẩn không phụ thuộc thứ tự utility cùng-lớp
          (`cn` chỉ join, không tailwind-merge). */}
      <Button
        ref={navToggleRef}
        size="icon"
        variant="ghost"
        aria-label="Thanh điều hướng"
        aria-expanded={navOpen}
        aria-controls="sidebar-desktop"
        title={navOpen ? 'Ẩn thanh điều hướng' : 'Hiện thanh điều hướng'}
        onClick={onToggleNav}
        className="max-lg:hidden lg:inline-flex"
      >
        {navOpen ? <PanelLeftClose aria-hidden="true" className="size-5" /> : <PanelLeftOpen aria-hidden="true" className="size-5" />}
      </Button>
      <p className="min-w-0 flex-1 truncate text-sm">
        <span className="hidden text-ink-muted sm:inline">Không gian làm việc › </span>
        <span className="font-semibold">{title}</span>
      </p>
      {children}
    </header>
  );
}
