'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { PickButtons } from '@/components/library/pick-buttons';

/**
 * Thanh gọn dính ở đỉnh bảng (Q5): chỉ hiện khi tiêu đề đã cuộn khỏi vùng nhìn thấy của bảng.
 * Đủ Thích, Danh sách rút gọn, Đã đọc. Không có IntersectionObserver (jsdom) thì thanh ẩn.
 */
export function DetailActionBar({ solution, watchRef }: { solution: SolutionDTO; watchRef: React.RefObject<HTMLElement | null> }) {
  const [compact, setCompact] = React.useState(false);
  React.useEffect(() => {
    const target = watchRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return undefined;
    const root = target.closest<HTMLElement>('[data-full-scroll]');
    const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting), { root });
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchRef]);
  return (
    <div
      role="group"
      aria-label="Hành động nhanh"
      hidden={!compact}
      className={compact ? 'sticky top-0 z-10 flex flex-wrap items-center justify-end gap-2 border-b border-line bg-surface py-2' : 'hidden'}
    >
      <PickButtons solution={solution} variant="square" buttons={['like', 'shortlist', 'read']} holdFocus />
    </div>
  );
}
