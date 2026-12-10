import * as React from 'react';
import { cn } from '@/lib/utils';
import { safeHttpUrl } from '@/lib/safe-url';

/**
 * `relative`: chữ `sr-only` định vị tuyệt đối theo link, không tràn ra ngoài trang (tránh cuộn ngang ở 375px).
 * `overflow-wrap:anywhere` chỉ ngắt giữa từ khi từ không vừa ô, nên cột hẹp không bị bóp thành từng ký tự.
 */
const DEFAULT_LINK_CLASS = 'relative underline underline-offset-2 [overflow-wrap:anywhere]';

/**
 * Link ra ngoài (R-49): chỉ http/https mới thành `<a>`, mở tab mới với `rel="noopener noreferrer"`.
 * URL không an toàn thì giữ nguyên chữ, không tạo link. `className` được gộp với class mặc định.
 * Chữ `(mở tab mới)` ẩn đọc cho trình đọc màn hình biết link mở tab khác.
 */
export function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  const safeHref = safeHttpUrl(href);
  if (safeHref === null) return <span>{children}</span>;
  return (
    <a href={safeHref} target="_blank" rel="noopener noreferrer" className={cn(DEFAULT_LINK_CLASS, className)}>
      {children}
      <span className="sr-only select-none"> (mở tab mới)</span>
    </a>
  );
}
