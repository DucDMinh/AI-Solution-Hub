'use client';

import * as React from 'react';

const MESSAGE = 'Đánh giá chưa được lưu. Rời trang?';

/**
 * Hỏi trước khi đóng bảng bằng cách không đi qua click `a[href]` (X, Esc, nền mờ, router.back/replace).
 * `true` = được phép rời.
 */
export function confirmDiscard(dirty: boolean): boolean {
  return !dirty || window.confirm(MESSAGE);
}

/**
 * `beforeunload` chỉ bắt reload/đóng tab. Next <Link> điều hướng phía client nên phải chặn click
 * ở capture phase (trước handler của Link). Nút Back của trình duyệt không chặn được.
 */
export function useUnsavedWarning(dirty: boolean): void {
  React.useEffect(() => {
    if (!dirty) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = MESSAGE;
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!link || link.getAttribute('target') === '_blank' || link.getAttribute('href')?.startsWith('#')) return;
      if (window.confirm(MESSAGE)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);
}
