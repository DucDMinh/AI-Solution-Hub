'use client';

import * as React from 'react';
import { flushSync } from 'react-dom';
import type { SolutionDTO } from '@aih/contracts';
import { useFullView, useFullViewOpen } from '@/components/detail/full-view-context';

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
  /** Query danh sách mà bảng đang bám theo; cập nhật khi bài còn trong danh sách sau đổi bộ lọc hoặc cache. */
  query: string;
  manual: boolean;
  trigger: HTMLElement | null;
}

interface QuickViewArgs {
  /** Bài còn trong danh sách sau khi áp thay đổi chưa lưu (`visibleSolutions`). */
  shown: readonly SolutionDTO[];
  /**
   * Id của trang đã tải, chưa áp thay đổi chưa lưu; `undefined` khi chưa có dữ liệu. Bài còn ở đây nhưng không còn
   * trong `shown` là do người dùng vừa đổi; không còn ở đây mà truy vấn giữ nguyên là do tải nền.
   */
  loadedIds: readonly string[] | undefined;
  apiQuery: string;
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
 * Home từ xl mở sẵn bài đầu, trừ khi người dùng đã đóng hoặc bài đã rời danh sách do chính họ đổi trong lượt này.
 * Tải nền làm mất bài thì không mở bài khác cho tới khi người dùng đổi trang hoặc bộ lọc (R-55).
 */
export function useQuickView({ shown, loadedIds, apiQuery, autoOpen, fallbackRef }: QuickViewArgs) {
  const wide = useIsWide();
  // Bảng xem đầy đủ phủ lên: xem nhanh giữ trạng thái, không tự mở bài và không nhận Esc/Ctrl+K.
  const fullOpen = useFullViewOpen();
  const { quickDismiss } = useFullView();
  const [open, setOpen] = React.useState<OpenState | null>(null);
  const autoOpenAllowed = React.useRef(true);
  /** Truy vấn mà tải nền vừa làm mất bài đang mở. */
  const heldQuery = React.useRef<string | null>(null);
  /** Lần đổi truy vấn kế tiếp do màn tự làm (lùi trang, sang tab), không phải người dùng. */
  const carryHold = React.useRef(false);

  React.useLayoutEffect(() => {
    if (heldQuery.current !== null && heldQuery.current !== apiQuery) {
      heldQuery.current = carryHold.current ? apiQuery : null;
      carryHold.current = false;
    }
    if (open && shown.some((solution) => solution.id === open.id)) {
      // Cửa sổ hẹp lại thì bảng Home mở sẵn đóng hẳn, không phải lựa chọn của người dùng nên không tắt mở sẵn.
      if (!wide && !open.manual) setOpen(null);
      else if (open.query !== apiQuery) setOpen({ ...open, query: apiQuery });
      return;
    }
    if (open) {
      // Đổi trang hoặc bộ lọc (truy vấn khác) thì Home mở bài đầu của danh sách mới.
      if (loadedIds?.includes(open.id)) autoOpenAllowed.current = false;
      else if (loadedIds && open.query === apiQuery) heldQuery.current = apiQuery;
      if (focusIsLost()) fallbackRef.current?.focus({ preventScroll: true });
    }
    const first = !fullOpen && autoOpen && wide && autoOpenAllowed.current && heldQuery.current === null ? shown[0] : undefined;
    if (first) setOpen({ id: first.id, query: apiQuery, manual: false, trigger: null });
    else if (open && !fullOpen) setOpen(null);
  }, [open, shown, loadedIds, apiQuery, autoOpen, wide, fallbackRef, fullOpen]);

  // Người dùng bấm ra ngoài bảng đầy đủ: xem nhanh phía sau đóng theo và không tự mở lại.
  const seenDismiss = React.useRef(quickDismiss);
  React.useEffect(() => {
    if (seenDismiss.current === quickDismiss) return;
    seenDismiss.current = quickDismiss;
    autoOpenAllowed.current = false;
    setOpen(null);
  }, [quickDismiss]);

  // Bảng đầy đủ vừa đóng mà focus đã mất (nút mở bảng bị gỡ cùng xem nhanh): đưa focus về thanh công cụ thay vì rơi về body.
  const wasFullOpen = React.useRef(fullOpen);
  React.useEffect(() => {
    const closed = wasFullOpen.current && !fullOpen;
    wasFullOpen.current = fullOpen;
    if (closed && focusIsLost()) fallbackRef.current?.focus({ preventScroll: true });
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
    setOpen({ id: solution.id, query: apiQuery, manual: true, trigger });
  }, [apiQuery]);

  const close = React.useCallback(() => dismiss(true), [dismiss]);
  /** Màn gọi ngay trước khi tự đổi truy vấn, để việc giữ sau tải nền đi theo sang truy vấn mới. */
  const keepHold = React.useCallback(() => {
    carryHold.current = heldQuery.current !== null;
  }, []);
  const solution = open ? shown.find((item) => item.id === open.id) : undefined;
  const current: OpenQuickView | null = open && solution ? { solution, manual: open.manual } : null;
  return { current, wide, openSolution, close, keepHold };
}
