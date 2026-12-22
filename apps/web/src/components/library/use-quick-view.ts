'use client';

import * as React from 'react';
import { flushSync } from 'react-dom';
import type { SolutionDTO } from '@aih/contracts';
import { useFullViewOpen } from '@/components/detail/full-view-context';

/** Ngưỡng xl (1280px, R-55): từ đây bảng xem nhanh nằm cạnh danh sách; dưới đó phủ lên kèm nền mờ. */
const WIDE_QUERY = '(min-width: 1280px)';

export function useIsWide(): boolean {
  const [wide, setWide] = React.useState(false);
  React.useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(WIDE_QUERY);
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  return wide;
}

export interface OpenQuickView {
  solution: SolutionDTO;
  /** Do người dùng bấm (đưa focus vào bảng) hay mở sẵn của Home (không cướp focus). */
  manual: boolean;
}

interface OpenState {
  id: string;
  manual: boolean;
  trigger: HTMLElement | null;
}

interface QuickViewArgs {
  /** Bài còn trong danh sách sau khi áp thay đổi chưa lưu (`visibleSolutions`). */
  shown: readonly SolutionDTO[];
  /** Id của trang đã tải, chưa áp thay đổi chưa lưu; `undefined` khi truy vấn mới đang tải (bảng đang mở chờ kết quả). */
  loadedIds: readonly string[] | undefined;
  /** Home mở sẵn bài đầu từ xl; Thư viện chỉ mở khi người dùng chọn. */
  autoOpen: boolean;
  fallbackRef: { readonly current: HTMLElement | null };
}

function focusIsLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body;
}

/**
 * Trạng thái bảng xem nhanh: mở theo bài, tự đóng khi bài rời danh sách (Thích, Rút gọn, Đã đọc, Khả thi, tải nền).
 * Home từ xl mở sẵn bài đầu khi có dữ liệu; khi bài đang mở rời danh sách vì bất kỳ lý do nào (người dùng đổi
 * trang, bộ lọc, tìm kiếm hoặc tải nền) thì không mở bài khác nữa, chỉ mở khi người dùng chọn bài (CR-071, R-55).
 */
export function useQuickView({ shown, loadedIds, autoOpen, fallbackRef }: QuickViewArgs) {
  const wide = useIsWide();
  // Bảng xem đầy đủ phủ lên: xem nhanh giữ trạng thái, không tự mở bài và không nhận Esc/Ctrl+K.
  const fullOpen = useFullViewOpen();
  const [open, setOpen] = React.useState<OpenState | null>(null);
  const autoOpenAllowed = React.useRef(true);

  // Bảng đầy đủ vừa đóng (X, Esc, nền mờ, Back, mọi đường): xem nhanh phía sau đóng theo và Home không mở lại (CR-079, R-55).
  // Layout effect để không vẽ khung xem nhanh hiện lại rồi mới đóng; đứng trước effect mở sẵn bên dưới để nó thấy `autoOpenAllowed` đã tắt.
  const fullWasOpen = React.useRef(fullOpen);
  const closedWith = React.useRef<{ trigger: HTMLElement | null } | null>(null);
  React.useLayoutEffect(() => {
    const closed = fullWasOpen.current && !fullOpen;
    fullWasOpen.current = fullOpen;
    if (!closed) return;
    autoOpenAllowed.current = false;
    if (!open) return;
    closedWith.current = { trigger: open.trigger };
    setOpen(null);
  }, [fullOpen, open]);

  React.useLayoutEffect(() => {
    if (open && shown.some((solution) => solution.id === open.id)) {
      // Cửa sổ hẹp lại thì bảng Home mở sẵn đóng hẳn, không phải lựa chọn của người dùng nên không tắt mở sẵn.
      if (!wide && !open.manual) setOpen(null);
      return;
    }
    // Truy vấn mới đang tải: giữ bảng để biết bài còn trong danh sách hay không khi có kết quả.
    if (open && loadedIds === undefined) return;
    if (open) {
      autoOpenAllowed.current = false;
      if (focusIsLost()) fallbackRef.current?.focus({ preventScroll: true });
    }
    const first = !fullOpen && autoOpen && wide && autoOpenAllowed.current ? shown[0] : undefined;
    if (first) setOpen({ id: first.id, manual: false, trigger: null });
    else if (open && !fullOpen) setOpen(null);
  }, [open, shown, loadedIds, autoOpen, wide, fallbackRef, fullOpen]);

  // Bảng đầy đủ vừa đóng mà focus đã mất (nút mở bảng bị gỡ cùng xem nhanh): trả về thẻ đã mở, không còn thì thanh công cụ, không rơi về body.
  const focusWasFullOpen = React.useRef(fullOpen);
  React.useEffect(() => {
    const closed = focusWasFullOpen.current && !fullOpen;
    focusWasFullOpen.current = fullOpen;
    if (!closed) return;
    const trigger = closedWith.current?.trigger;
    closedWith.current = null;
    if (!focusIsLost()) return;
    (trigger?.isConnected ? trigger : fallbackRef.current)?.focus({ preventScroll: true });
  }, [fullOpen, fallbackRef]);

  /** Đóng theo người dùng: không mở lại bài nào trong lượt này. `restore` = đưa focus về nơi mở bảng nếu focus đang ở trong bảng hoặc đã mất. */
  const dismiss = React.useCallback((restore: boolean) => {
    autoOpenAllowed.current = false;
    const trigger = open?.trigger;
    const focusInPanel = Boolean(document.activeElement?.closest('[data-quick-view]'));
    setOpen(null);
    if (!restore || !(focusInPanel || focusIsLost())) return;
    (trigger?.isConnected ? trigger : fallbackRef.current)?.focus({ preventScroll: true });
  }, [open, fallbackRef]);

  React.useEffect(() => {
    if (!open || fullOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      // Esc của popover khác (Khoảng ngày...) có thể đến sau listener này trong cùng lượt; đợi xong mới quyết định.
      window.setTimeout(() => {
        if (!event.defaultPrevented) dismiss(true);
      }, 0);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, dismiss, fullOpen]);

  // Hộp thoại phủ lên (dưới xl): Ctrl/Cmd+K đóng bảng trước để ô tìm kiếm (listener bubble của search-box) lấy được focus.
  React.useEffect(() => {
    if (!open || wide || fullOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey)) return;
      flushSync(() => dismiss(false));
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, wide, dismiss, fullOpen]);

  const openSolution = React.useCallback((solution: SolutionDTO, trigger: HTMLElement) => {
    setOpen({ id: solution.id, manual: true, trigger });
  }, []);

  const close = React.useCallback(() => dismiss(true), [dismiss]);
  const solution = open ? shown.find((item) => item.id === open.id) : undefined;
  const current: OpenQuickView | null = open && solution ? { solution, manual: open.manual } : null;
  return { current, wide, openSolution, close };
}
