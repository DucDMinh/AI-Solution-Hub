'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { isDetailPath, LIBRARY_PATH } from '@/lib/library-paths';

/**
 * Trạng thái bảng xem đầy đủ dùng chung cho layout, Thư viện, xem nhanh và thanh tìm kiếm.
 * Tách khỏi panel để màn danh sách import được mà không kéo cả bảng vào.
 * Không có provider (test, màn lẻ) thì mọi giá trị đều là "đóng".
 */
export interface FullViewState {
  /** Bảng mở từ trong app (slot `@full`, soft navigation). */
  slotMounted: boolean;
  /** Trang `/solutions/[id]` mở thẳng hoặc tải lại (chế độ B, D1). */
  directMounted: boolean;
  /** Đường dẫn màn nền gần nhất không phải chi tiết; null khi mở thẳng từ đầu. */
  backgroundPath: string | null;
  /** Tăng mỗi lần người dùng bấm ra ngoài bảng đầy đủ: xem nhanh phía sau đóng theo. */
  quickDismiss: number;
  dismissQuickView: () => void;
  setSlotMounted: (mounted: boolean) => void;
  setDirectMounted: (mounted: boolean) => void;
}

const CLOSED: FullViewState = {
  slotMounted: false,
  directMounted: false,
  backgroundPath: null,
  quickDismiss: 0,
  dismissQuickView: () => undefined,
  setSlotMounted: () => undefined,
  setDirectMounted: () => undefined,
};

export const FullViewContext = React.createContext<FullViewState>(CLOSED);

export function useFullView(): FullViewState {
  return React.useContext(FullViewContext);
}

/** Bảng đang mở ở một trong hai chế độ: nền bị inert, phím tắt và xem nhanh nhường chỗ. */
export function useFullViewOpen(): boolean {
  const { slotMounted, directMounted } = useFullView();
  return slotMounted || directMounted;
}

/**
 * Màn nào được hiển thị sau lớp nền: khi URL là chi tiết thì lấy màn trước đó (chế độ A),
 * mở thẳng thì Thư viện (chế độ B). Màn danh sách dùng biến này để chọn ô tìm trên topbar.
 */
export function shellPathFor(pathname: string, backgroundPath: string | null): string {
  if (!isDetailPath(pathname)) return pathname;
  return backgroundPath ?? LIBRARY_PATH;
}

export function FullViewProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [slotMounted, setSlotMounted] = React.useState(false);
  const [directMounted, setDirectMounted] = React.useState(false);
  const [quickDismiss, setQuickDismiss] = React.useState(0);
  const dismissQuickView = React.useCallback(() => setQuickDismiss((count) => count + 1), []);
  const backgroundRef = React.useRef<string | null>(null);
  // Ghi trong render là an toàn: giá trị chỉ phụ thuộc pathname và chạy lại cho cùng kết quả.
  if (!isDetailPath(pathname)) backgroundRef.current = pathname;
  const value = React.useMemo<FullViewState>(() => ({
    slotMounted,
    directMounted,
    backgroundPath: backgroundRef.current,
    quickDismiss,
    dismissQuickView,
    setSlotMounted,
    setDirectMounted,
  }), [slotMounted, directMounted, pathname, quickDismiss, dismissQuickView]);
  return <FullViewContext.Provider value={value}>{children}</FullViewContext.Provider>;
}
