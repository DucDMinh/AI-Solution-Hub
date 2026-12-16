'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { PickButtons } from '@/components/library/pick-buttons';

/** Topbar là `header` đầu tiên trong vùng app (cùng cha với `main#main`), đứng trước nội dung trang. */
function findTopbar(from: HTMLElement): HTMLElement | null {
  return from.closest('main')?.parentElement?.querySelector<HTMLElement>('header') ?? null;
}

/**
 * Đo chiều cao topbar vào `--topbar-h` của thanh: topbar cao thêm khi xuống dòng ở màn hẹp.
 * Không có ResizeObserver (jsdom) thì CSS giữ dự phòng 68px.
 */
function useTopbarHeight(barRef: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const bar = barRef.current;
    const topbar = bar ? findTopbar(bar) : null;
    if (!bar || !topbar) return;
    const measure = () => bar.style.setProperty('--topbar-h', `${topbar.offsetHeight}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(topbar);
    return () => observer.disconnect();
  }, [barRef]);
}

/**
 * Thanh nút dính của Chi tiết (CR-061). Dưới md: hàng ngay dưới topbar, nền đặc, chỉ biểu tượng.
 * Từ md: ô riêng bên phải nội dung (lưới của article), nên dính trong ô này không che nội dung.
 */
export function DetailActionBar({ solution }: { solution: SolutionDTO }) {
  const barRef = React.useRef<HTMLDivElement>(null);
  useTopbarHeight(barRef);
  return (
    <div
      ref={barRef}
      role="group"
      aria-label="Hành động"
      className="sticky top-[var(--topbar-h,68px)] z-[var(--z-dock)] flex justify-end self-start border-b border-line bg-surface p-2 md:top-[calc(var(--topbar-h,68px)_+_1rem)] md:col-start-2 md:row-start-1 md:block md:border-0 md:bg-transparent md:p-0"
    >
      <PickButtons solution={solution} responsive />
    </div>
  );
}
