'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Bell, Bookmark, ChartColumn, CircleHelp, Columns2, Database, Folder, LayoutGrid, Link2, RefreshCw, Sheet, Sparkles, Tag,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface NavCounts {
  shortlist?: number;
  compare?: number;
  portfolio?: number;
}

interface NavItem {
  label: string;
  icon: LucideIcon;
  /** Không có href = màn thuộc layer sau, hiển thị "Sắp có". */
  href?: string;
  count?: keyof NavCounts;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Khám phá',
    items: [
      { label: 'Thư viện giải pháp', icon: LayoutGrid, href: '/' },
      { label: 'Shortlist', icon: Bookmark, count: 'shortlist', href: '/?shortlisted=true' },
      { label: 'So sánh', icon: Columns2, count: 'compare', href: '/compare' },
      { label: 'Portfolio', icon: Folder, count: 'portfolio', href: '/portfolio' },
    ],
  },
  {
    title: 'Vận hành',
    items: [
      { label: 'Phân tích', icon: ChartColumn, href: '/analytics' },
      { label: 'Nhật ký đồng bộ', icon: RefreshCw, href: '/sync' },
      { label: 'Quản lý thẻ', icon: Tag },
      { label: 'Thông báo', icon: Bell },
      { label: 'Kiểm tra nguồn', icon: Link2 },
      { label: 'Sao lưu & khôi phục', icon: Database },
    ],
  },
];

const SHORTLIST_HREF = '/?shortlisted=true';

/** Thư viện và Shortlist cùng pathname `/`, phân biệt bằng query `shortlisted`. */
function isActive(href: string | undefined, pathname: string, shortlisted: boolean): boolean {
  if (href === SHORTLIST_HREF) return pathname === '/' && shortlisted;
  if (href === '/') return (pathname === '/' && !shortlisted) || pathname.startsWith('/solutions');
  return href === pathname;
}

const ITEM = 'flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 text-sm';

interface SidebarProps {
  pathname: string;
  counts: NavCounts;
  shortlisted?: boolean;
}

function NavEntry({ item, pathname, counts, shortlisted = false }: SidebarProps & { item: NavItem }) {
  const { icon: Icon, label, href } = item;
  const count = item.count ? (counts[item.count] ?? 0) : 0;
  const active = isActive(href, pathname, shortlisted);
  const content = (
    <>
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className="min-w-0 flex-1">{label}</span>
      {count > 0 ? (
        <span className="rounded-[var(--radius-pill)] bg-surface-sage px-2 text-xs font-semibold tabular-nums">
          {count}
          <span className="sr-only"> mục đã chọn</span>
        </span>
      ) : null}
    </>
  );

  if (!href) {
    return (
      <span aria-disabled="true" title="Sắp có ở layer sau" className={cn(ITEM, 'text-ink-muted')}>
        {content}
        <span className="sr-only">, sắp có</span>
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(ITEM, active ? 'bg-brand-soft font-semibold text-brand' : 'hover:bg-surface-sage')}
    >
      {content}
    </Link>
  );
}

export function SidebarContent({ pathname, counts, shortlisted }: SidebarProps) {
  return (
    <div className="flex min-h-full flex-col gap-5 p-3">
      <div className="flex items-center gap-3 px-2 pt-2">
        <span className="flex size-8 items-center justify-center rounded-[var(--radius-md)] bg-brand-deep text-surface">
          <Sparkles aria-hidden="true" className="size-5" />
        </span>
        <p className="leading-tight font-bold">
          AI Solutions Hub
          <span className="block text-xs font-normal text-ink-muted">Không gian nội bộ</span>
        </p>
      </div>
      <nav aria-label="Điều hướng chính" className="flex flex-col gap-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="flex flex-col gap-1">
            <p className="px-3 text-xs font-semibold text-ink-muted">{group.title}</p>
            {group.items.map((item) => (
              <NavEntry key={item.label} item={item} pathname={pathname} counts={counts} shortlisted={shortlisted} />
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-2 border-t border-line px-2 pt-3 text-xs text-ink-muted">
        <p className="flex items-center gap-2">
          <Sheet aria-hidden="true" className="size-4 shrink-0" /> Google Sheets là nguồn dữ liệu mẫu
        </p>
        <p className="flex items-center gap-2">
          <CircleHelp aria-hidden="true" className="size-4 shrink-0" /> Danh mục màn hình (sắp có)
        </p>
      </div>
    </div>
  );
}
