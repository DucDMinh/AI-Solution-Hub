import * as React from 'react';

/** Bề rộng tờ A4 (210mm) tính bằng px CSS. */
const SHEET_WIDTH_PX = (210 * 96) / 25.4;

/**
 * Đặt `--pf-scale` trên khung xem trước để tờ A4 cố định 210mm thu nhỏ vừa khung, không bị cắt mép phải.
 * Chỉ thu nhỏ (tối đa 1); bản in không dùng biến này (globals.css đặt zoom: 1 trong @media print).
 */
export function useFitScale(ref: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const frame = ref.current;
    if (!frame || typeof ResizeObserver === 'undefined') return;
    const apply = () => {
      const style = getComputedStyle(frame);
      const inner = frame.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      const scale = inner > 0 ? Math.min(1, inner / SHEET_WIDTH_PX) : 1;
      frame.style.setProperty('--pf-scale', scale.toFixed(4));
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [ref]);
}
