'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Bell, Bookmark, BookOpenCheck, ChartColumn, Folder, Heart, House, LayoutGrid, Newspaper, PanelLeftClose, RefreshCw,
  Tag, type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HOME_PATH, isDetailPath, isListPath, LIBRARY_PATH, type ListPath } from '@/lib/library-paths';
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

const SHORTLIST_HREF = `${LIBRARY_PATH}?shortlisted=1`;
const LIKED_HREF = `${LIBRARY_PATH}?liked=1`;
const READ_HREF = `${LIBRARY_PATH}?read=1`;

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Khám phá',
    items: [
      { label: 'Home', icon: House, href: HOME_PATH, section: 'home' },
      { label: 'Thư viện giải pháp', icon: LayoutGrid, href: LIBRARY_PATH, section: 'home' },
      { label: 'Danh sách rút gọn', icon: Bookmark, count: 'shortlist', href: SHORTLIST_HREF, section: 'shortlisted' },
      { label: 'Đã thích', icon: Heart, count: 'liked', href: LIKED_HREF, section: 'liked' },
      { label: 'Đã đọc', icon: BookOpenCheck, count: 'read', href: READ_HREF, section: 'read' },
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

/** Các mục danh sách dùng query để chia sẻ cùng route; thứ tự cờ khớp `librarySection`. */
function isActive(href: string | undefined, { pathname, shortlisted, liked, read }: SidebarProps): boolean {
  if (isListPath(pathname)) {
    const flagged = read ? READ_HREF : liked ? LIKED_HREF : shortlisted ? SHORTLIST_HREF : undefined;
    return href === (flagged ?? pathname);
  }
  if (isDetailPath(pathname)) return href === (read ? READ_HREF : liked ? LIKED_HREF : LIBRARY_PATH);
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
  /** Nút đóng của drawer mobile: đặt cuối hàng logo để không chiếm hàng riêng và đẩy logo xuống. */
  closeSlot?: React.ReactNode;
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
        <span className="rounded-[var(--radius-pill)] bg-nav-active px-2 text-nav-ink text-xs font-semibold tabular-nums">
          {count}
          <span className="sr-only"> mục đã chọn</span>
        </span>
      ) : null}
    </>
  );

  if (!href) {
    return (
      <span aria-disabled="true" title="Sắp có ở layer sau" className={cn(ITEM, 'text-nav-muted')}>
        {content}
        <span className="text-xs">(sắp có)</span>
      </span>
    );
  }
  return (
    <Link
      href={href}
      onNavigate={(event) => {
        if (!section || !sidebar.navigate) return;
        const { pathname, search } = window.location;
        // Home và Thư viện cùng mục không cờ: "đang mở" còn đòi đúng màn của mục vừa bấm.
        const itemPath: ListPath = href === HOME_PATH ? HOME_PATH : LIBRARY_PATH;
        const current = pathname === itemPath ? parseLibraryQuery(Object.fromEntries(new URLSearchParams(search))) : undefined;
        if (current && librarySection(current) === section) {
          event.preventDefault();
          const restored = restoreActiveLibraryFilters(section, current, itemPath);
          if (restored) sidebar.navigate(restored);
          return;
        }
        const destination = librarySectionHref(section, itemPath);
        if (destination !== href) {
          event.preventDefault();
          sidebar.navigate(destination);
        }
      }}
      aria-current={active ? 'page' : undefined}
      className={cn(ITEM, active ? 'bg-nav-active font-semibold text-nav-ink' : 'text-nav-muted hover:bg-nav-active hover:text-nav-ink')}
    >
      {content}
    </Link>
  );
}

export function SidebarContent({ onCloseNav, navCloseRef, closeSlot, ...sidebar }: SidebarContentProps) {
  return (
    <div className="relative isolate flex min-h-full flex-col gap-5 bg-linear-to-b from-nav to-nav-deep p-2 text-nav-ink">
      <Image src="/brand/sidebar-wave.jpg" alt="" width={207} height={167} className="pointer-events-none absolute right-0 bottom-0 -z-10 h-auto w-full opacity-90 [mask-image:linear-gradient(transparent,black_34%)]" />
      {/* Drawer mobile (có `closeSlot`): hàng logo + X dính trên cùng khi menu cao hơn màn hình (CR-076). Offset âm bù p-2 của khung nên logo vẫn ở y=16, không nhảy khi dính. Desktop không đổi. */}
      <div className={closeSlot ? 'sticky top-0 z-10 -mx-2 -mt-2 flex items-center gap-1 bg-nav px-3 pt-4' : 'flex items-center gap-1 px-1 pt-2'}>
        <div className="min-w-0">
          <Image src="/brand/nta-logo-white.png" alt="NTA" width={128} height={36} className="h-auto max-w-full" />
          <p className="mt-1 text-xs font-semibold">AI Solutions Hub</p>
        </div>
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
            className="ml-auto shrink-0 text-nav-ink hover:bg-nav-active hover:text-nav-ink"
          >
            <PanelLeftClose aria-hidden="true" className="size-5" />
          </Button>
        ) : null}
        {closeSlot}
      </div>
      <nav aria-label="Điều hướng chính" className="flex flex-col gap-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="flex flex-col gap-1">
            <p className="px-3 text-xs font-semibold text-nav-muted">{group.title}</p>
            {group.items.map((item) => (
              <NavEntry key={item.label} item={item} {...sidebar} />
            ))}
          </div>
        ))}
      </nav>
    </div>
  );
}
