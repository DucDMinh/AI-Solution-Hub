'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Bell, Bookmark, BookOpenCheck, ChartColumn, Folder, Heart, LayoutGrid, Newspaper, PanelLeftClose, RefreshCw, Sparkles, Tag,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { librarySection, parseLibraryQuery, type LibrarySection } from '@/lib/library-query';
import { librarySectionHref, restoreActiveLibraryFilters } from '@/lib/library-section-filters';
import { cn } from '@/lib/utils';

export interface NavCounts {
  shortlist?: number;
  liked?: number;
  read?: number;
  portfolio?: number;
}

interface NavItem {
  label: string;
  icon: LucideIcon;
  /** Không có href = màn thuộc layer sau, hiển thị "Sắp có". */
  href?: string;
  count?: keyof NavCounts;
  section?: LibrarySection;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Khám phá',
    items: [
      { label: 'Thư viện giải pháp', icon: LayoutGrid, href: '/', section: 'home' },
      { label: 'Danh sách rút gọn', icon: Bookmark, count: 'shortlist', href: '/?shortlisted=1', section: 'shortlisted' },
      { label: 'Đã thích', icon: Heart, count: 'liked', href: '/?liked=1', section: 'liked' },
      { label: 'Đã đọc', icon: BookOpenCheck, count: 'read', href: '/?read=1', section: 'read' },
      { label: 'Hồ sơ giải pháp', icon: Folder, count: 'portfolio', href: '/portfolio' },
      { label: 'Tin tức', icon: Newspaper, href: '/news' },
    ],
  },
  {
    title: 'Vận hành',
    items: [
      { label: 'Phân tích', icon: ChartColumn, href: '/analytics' },
      { label: 'Nhật ký đồng bộ', icon: RefreshCw, href: '/sync' },
      { label: 'Quản lý thẻ', icon: Tag, href: '/tags' },
      { label: 'Thông báo', icon: Bell },
    ],
  },
];

const SHORTLIST_HREF = '/?shortlisted=1';
const LIKED_HREF = '/?liked=1';
const READ_HREF = '/?read=1';

/** Các mục danh sách dùng query để chia sẻ cùng route Thư viện. */
function isActive(href: string | undefined, { pathname, shortlisted, liked, read }: SidebarProps): boolean {
  if (read && (pathname === '/' || pathname.startsWith('/solutions/'))) return href === READ_HREF;
  if (pathname === '/') {
    if (liked) return href === LIKED_HREF;
    if (shortlisted) return href === SHORTLIST_HREF;
    return href === '/';
  }
  if (pathname.startsWith('/solutions/')) return href === (liked ? LIKED_HREF : '/');
  return href === pathname;
}

const ITEM = 'flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 text-sm';

interface SidebarProps {
  pathname: string;
  counts: NavCounts;
  shortlisted?: boolean;
  liked?: boolean;
  read?: boolean;
  navigate?: (href: string) => void;
}

interface SidebarContentProps extends SidebarProps {
  /** Chỉ bản desktop truyền (và chỉ khi sidebar đang mở): render nút đóng ở cuối hàng logo. Drawer không truyền → markup hàng logo giữ nguyên. */
  onCloseNav?: () => void;
  /** Ref nút đóng: AppShell focus vào đây sau khi sidebar mở (pending-focus, xem app-shell). */
  navCloseRef?: React.Ref<HTMLButtonElement>;
}

function NavEntry({ item, ...sidebar }: SidebarProps & { item: NavItem }) {
  const { icon: Icon, label, href, section } = item;
  const count = item.count ? sidebar.counts[item.count] : undefined;
  const active = isActive(href, sidebar);
  const content = (
    <>
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className="min-w-0 flex-1">{label}</span>
      {count !== undefined && (count > 0 || item.count === 'liked' || item.count === 'read') ? (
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
      onNavigate={(event) => {
        if (!section || !sidebar.navigate) return;
        const { pathname, search } = window.location;
        const current = pathname === '/' ? parseLibraryQuery(Object.fromEntries(new URLSearchParams(search))) : undefined;
        if (current && librarySection(current) === section) {
          event.preventDefault();
          const restored = restoreActiveLibraryFilters(section, current);
          if (restored) sidebar.navigate(restored);
          return;
        }
        const destination = librarySectionHref(section);
        if (destination !== href) {
          event.preventDefault();
          sidebar.navigate(destination);
        }
      }}
      aria-current={active ? 'page' : undefined}
      className={cn(ITEM, active ? 'bg-brand-soft font-semibold text-brand' : 'hover:bg-surface-sage')}
    >
      {content}
    </Link>
  );
}

export function SidebarContent({ onCloseNav, navCloseRef, ...sidebar }: SidebarContentProps) {
  return (
    <div className="flex min-h-full flex-col gap-5 p-3">
      {/* gap-1 + typography gọn: giữ hàng logo 1 dòng khi có nút đóng 44px trong sidebar 232px (CR-030). */}
      <div className="flex items-center gap-1 px-2 pt-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-brand-deep text-surface">
          <Sparkles aria-hidden="true" className="size-5" />
        </span>
        <p className="leading-tight font-bold text-[0.8125rem]">
          AI Solutions Hub
          <span className="block text-[0.6875rem] font-normal text-ink-muted">Không gian nội bộ</span>
        </p>
        {/* Chỉ bản desktop khi mở mới có `onCloseNav`: drawer mobile không truyền → không có nút trùng nút X. */}
        {onCloseNav ? (
          <Button
            ref={navCloseRef}
            size="icon"
            variant="ghost"
            aria-label="Thanh điều hướng"
            aria-expanded={true}
            aria-controls="sidebar-desktop"
            title="Ẩn thanh điều hướng"
            onClick={onCloseNav}
            className="ml-auto shrink-0"
          >
            <PanelLeftClose aria-hidden="true" className="size-5" />
          </Button>
        ) : null}
      </div>
      <nav aria-label="Điều hướng chính" className="flex flex-col gap-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="flex flex-col gap-1">
            <p className="px-3 text-xs font-semibold text-ink-muted">{group.title}</p>
            {group.items.map((item) => (
              <NavEntry key={item.label} item={item} {...sidebar} />
            ))}
          </div>
        ))}
      </nav>
    </div>
  );
}
