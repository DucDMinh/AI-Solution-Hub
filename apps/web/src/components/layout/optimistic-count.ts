'use client';

import * as React from 'react';

/** Số đếm từ server, kèm `order` lúc bắt đầu tải (cùng mẫu `fetchedBefore` của danh sách và `withEdits`). */
export interface CountSnapshot {
  total: number;
  fetchedBefore: number;
}

interface SavedDelta {
  order: number;
  delta: number;
}

interface Overlay {
  /** Chênh lệch của các lần đang lưu, chưa có `order`. */
  inFlight: number;
  /** Chênh lệch đã lưu xong, kèm `order` của lần lưu đó. */
  saved: SavedDelta[];
}

/** Chỉ cộng các lần lưu xảy ra sau khi số server được tải; lần lưu cũ đã nằm trong số server. */
function savedSince(saved: SavedDelta[], fetchedBefore: number): number {
  return saved.filter((entry) => entry.order > fetchedBefore).reduce((sum, entry) => sum + entry.delta, 0);
}

/**
 * Số đếm sidebar đổi ngay khi đang lưu (±1). Khi lưu xong, chênh lệch được ghi kèm `order`; khi số server
 * tải sau lần đó thì chênh lệch tự hết hiệu lực, nên không đếm đôi và không kẹt sai.
 */
export function useOptimisticCount(snapshot: CountSnapshot | undefined) {
  const [overlay, setOverlay] = React.useState<Overlay>({ inFlight: 0, saved: [] });
  const displayed = snapshot === undefined
    ? undefined
    : snapshot.total + overlay.inFlight + savedSince(overlay.saved, snapshot.fetchedBefore);

  const start = React.useCallback((delta: number) => {
    setOverlay((current) => ({ ...current, inFlight: current.inFlight + delta }));
  }, []);
  const cancel = React.useCallback((delta: number) => {
    setOverlay((current) => ({ ...current, inFlight: current.inFlight - delta }));
  }, []);
  const settle = React.useCallback((delta: number, order: number) => {
    setOverlay((current) => ({
      inFlight: current.inFlight - delta,
      saved: [...current.saved, { order, delta }],
    }));
  }, []);

  return { displayed, start, cancel, settle };
}
