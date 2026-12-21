'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { LibraryScreen } from '@/components/library/library-screen';
import { LIBRARY_PATH } from '@/lib/library-paths';
import { cn } from '@/lib/utils';
import { DetailScreen } from './detail-screen';
import { useFullView } from './full-view-context';
import { confirmDiscard } from './use-unsaved-warning';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Đóng theo nơi chuỗi bắt đầu, không theo màn đang render (D1): mở thẳng thì về Thư viện bằng replace,
 * mở từ trong app thì quay lại màn trước bằng back. Bài trước/sau dùng replace nên không làm đầy lịch sử.
 */
function useCloseFullView(query: string, direct: boolean, dirtyRef: { current: boolean }) {
  const router = useRouter();
  /** Trả về `false` khi người dùng từ chối bỏ đánh giá chưa lưu (bảng vẫn mở). */
  return React.useCallback((): boolean => {
    if (!confirmDiscard(dirtyRef.current)) return false;
    if (direct) router.replace(`${LIBRARY_PATH}${query}`);
    else router.back();
    return true;
  }, [direct, query, router, dirtyRef]);
}

/** Esc đóng bảng, trừ khi một <dialog> con (lightbox, hộp sửa thẻ) đang mở: nó đóng trước. */
function useEscapeToClose(close: () => unknown) {
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [close]);
}

/** Đếm bảng đang khoá cuộn: bài trước/sau làm hai bảng mount/unmount lệch nhau, chỉ trả giá trị gốc khi bảng cuối đóng. */
let scrollLocks = 0;
let overflowBeforeLock = '';
/** Thời điểm bảng gần nhất đóng: bảng mở ngay sau đó (qua khoảng trống của slot) không trượt lại. */
let lastPanelClosedAt = 0;
const RECENT_CLOSE_MS = 300;

/** Chỉ trượt khi mở từ trong app và không có bảng khác đang sống hoặc vừa đóng (CR-074). */
function slideInAllowed(fromSlot: boolean): boolean {
  return fromSlot && scrollLocks === 0 && Date.now() - lastPanelClosedAt >= RECENT_CLOSE_MS;
}

/** Khoá cuộn nền, đưa focus vào bảng; khi đóng trả focus về nơi đã mở (nếu còn trong DOM). */
function useDialogFocus(sectionRef: React.RefObject<HTMLElement | null>, host: HTMLElement | null) {
  // Lấy ở lần render đầu: đến lúc effect chạy, nền đã inert và focus có thể đã rơi về body (SSR không có document).
  const [opener] = React.useState(() => (typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null));
  React.useEffect(() => {
    // Bảng chỉ có trong DOM sau khi `host` sẵn sàng; trước đó chưa khoá cuộn, chưa lấy focus.
    if (!host) return undefined;
    if (scrollLocks === 0) overflowBeforeLock = document.body.style.overflow;
    scrollLocks += 1;
    document.body.style.overflow = 'hidden';
    sectionRef.current?.focus({ preventScroll: true });
    return () => {
      scrollLocks -= 1;
      lastPanelClosedAt = Date.now();
      if (scrollLocks === 0) document.body.style.overflow = overflowBeforeLock;
      // Đợi commit: nền đang inert đến khi bảng unmount xong mới nhận focus.
      window.setTimeout(() => {
        if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
      }, 0);
    };
  }, [sectionRef, host, opener]);
}

/** Tab vòng trong bảng, không lọt ra nền đang inert. */
function trapTab(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return;
  // Tab trong panel đang ẩn (`hidden`, vẫn mounted để giữ nội dung) không focus được: bỏ khỏi vòng.
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest('[hidden]'));
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === event.currentTarget)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/** Bảng chỉ vẽ sau khi mount để portal có `document.body`; SSR không có DOM. */
function usePortalHost(): HTMLElement | null {
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => setHost(document.body), []);
  return host;
}

/** Bảng xem đầy đủ (R-55): một `role="dialog"` ở body, nền mờ, nút đóng và Esc đều qua `close`. */
export function FullViewPanel({ id, query, fromSlot }: { id: string; query: string; fromSlot: boolean }) {
  const { directMounted, dismissQuickView } = useFullView();
  // Chốt ở render đầu: lúc đó bảng cũ (bài trước/sau) còn sống nên scrollLocks > 0 và không trượt lại (CR-074).
  const [slide] = React.useState(() => slideInAllowed(fromSlot));
  const titleId = React.useId();
  const dirtyRef = React.useRef(false);
  const sectionRef = React.useRef<HTMLElement>(null);
  const close = useCloseFullView(query, directMounted, dirtyRef);
  useEscapeToClose(close);
  const host = usePortalHost();
  useDialogFocus(sectionRef, host);
  if (!host) return null;
  return createPortal(
    <div className="print:hidden">
      <div
        aria-hidden="true"
        data-testid="full-view-backdrop"
        onClick={() => { if (close()) dismissQuickView(); }}
        className={cn('fixed inset-0 z-[var(--z-scrim)] bg-[rgba(150,150,205,.18)]', slide && 'animate-scrim-in motion-reduce:animate-none')}
      />
      <section
        ref={sectionRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={trapTab}
        className={cn(
          'fixed top-[14px] right-0 bottom-0 z-[var(--z-scrim)] flex w-[860px] max-w-full flex-col overflow-hidden rounded-tl-[14px] bg-surface-soft shadow-[-14px_0_40px_rgba(40,40,120,.14)] outline-none max-[699px]:top-0 max-[699px]:rounded-none',
          slide && 'animate-panel-in motion-reduce:animate-none',
        )}
      >
        <div data-full-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6">
          <DetailScreen id={id} query={query} titleId={titleId} dirtyRef={dirtyRef} onClose={close} />
        </div>
      </section>
    </div>,
    host,
  );
}

/** Chế độ B: `/solutions/[id]` mở thẳng hoặc tải lại. Nền là Thư viện; bảng nằm trên. */
export function DirectFullView({ id, query }: { id: string; query: string }) {
  const { slotMounted, setDirectMounted } = useFullView();
  React.useLayoutEffect(() => {
    setDirectMounted(true);
    return () => setDirectMounted(false);
  }, [setDirectMounted]);
  return (
    <>
      <React.Suspense>
        <LibraryScreen variant="library" />
      </React.Suspense>
      {/* Bài trước/sau trong chế độ B mở bảng thứ hai ở slot @full; bảng này nhường chỗ, không giữ Esc hay form. */}
      {slotMounted ? null : <FullViewPanel id={id} query={query} fromSlot={false} />}
    </>
  );
}

/** Chế độ A: slot `@full` (mở từ trong app). Nền là màn đang mở, do layout giữ. */
export function SlotFullView({ id, query }: { id: string; query: string }) {
  const { setSlotMounted } = useFullView();
  React.useLayoutEffect(() => {
    setSlotMounted(true);
    return () => setSlotMounted(false);
  }, [setSlotMounted]);
  return <FullViewPanel id={id} query={query} fromSlot />;
}
