'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { PickButtons } from '@/components/library/pick-buttons';

/**
 * Thanh gọn dính ở đỉnh bảng (Q5): ba nút nổi, không có nền, chỉ hiện khi tiêu đề đã cuộn khỏi vùng nhìn thấy của bảng.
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
      // Chỉ ba nút nổi ở đỉnh bảng: hàng cao 0 nên không có thanh nền trắng và không đẩy nội dung xuống.
      className={compact ? 'sticky top-0 z-10 flex h-0 items-start justify-end' : 'hidden'}
    >
      <div className="flex items-center gap-2 pt-2">
        <PickButtons solution={solution} variant="square" buttons={['like', 'shortlist', 'read']} holdFocus />
      </div>
    </div>
  );
}
