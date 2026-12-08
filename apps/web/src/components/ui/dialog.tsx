'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface DialogProps {
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

interface DialogContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  triggerRef: React.MutableRefObject<HTMLElement | null>;
  titleId: string;
  descId: string;
  hasDescription: boolean;
  setHasDescription: (present: boolean) => void;
}

const DialogContext = React.createContext<DialogContextValue | null>(null);

function useDialog(): DialogContextValue {
  const context = React.useContext(DialogContext);
  if (!context) throw new Error('Dialog components must be used inside Dialog.');
  return context;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Đồng bộ native <dialog> theo state `open`. `resync` đổi khi browser tự đóng dialog. */
function useNativeDialogSync(open: boolean, dialogRef: React.RefObject<HTMLDialogElement | null>, resync: number) {
  React.useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open, dialogRef, resync]);
}

/** Focus title khi mở; trả focus về trigger chỉ khi chuyển true → false (không phải lúc mount đóng). */
function useDialogFocus(open: boolean, dialogRef: React.RefObject<HTMLDialogElement | null>, resync: number) {
  const { triggerRef, titleId } = useDialog();
  const wasOpenRef = React.useRef(open);
  React.useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (open) {
      dialogRef.current?.querySelector<HTMLElement>(`[id="${titleId}"]`)?.focus({ preventScroll: true });
    } else if (wasOpen) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [open, titleId, dialogRef, triggerRef, resync]);
}

/** Tab / Shift+Tab xoay vòng first ↔ last trong dialog, kể cả khi focus đang ở title. */
function useFocusTrap(open: boolean, dialogRef: React.RefObject<HTMLDialogElement | null>) {
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const active = document.activeElement;
      if (event.key !== 'Tab' || !active) return;
      // Đọc lại mỗi lần bấm: nội dung dialog có thể đổi sau khi mở.
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      const direction = event.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
      if (items.some((item) => item !== active && active.compareDocumentPosition(item) & direction)) return;
      event.preventDefault();
      items.at(event.shiftKey ? -1 : 0)?.focus({ preventScroll: true });
    };

    dialog.addEventListener('keydown', handleKeyDown);
    return () => dialog.removeEventListener('keydown', handleKeyDown);
  }, [open, dialogRef]);
}

type DismissHandlers = Pick<React.DialogHTMLAttributes<HTMLDialogElement>, 'onCancel' | 'onClose' | 'onSubmitCapture'>;

/**
 * Yêu cầu đóng đến từ native <dialog>. Browser có thể tự đóng dù `cancel` đã bị chặn
 * (Chrome: Esc lần hai không kèm thao tác người dùng) hoặc đóng qua form method="dialog",
 * nên state phải được đồng bộ lại ở `close`.
 */
function useNativeDismiss(consumer: DismissHandlers) {
  const { open, setOpen } = useDialog();
  const vetoedRef = React.useRef(false);
  const [resync, setResync] = React.useState(0);

  React.useEffect(() => {
    if (!open) vetoedRef.current = false;
  }, [open]);

  const handlers: DismissHandlers = {
    onCancel: (event) => {
      // `cancel` của phần tử con (vd input file) nổi lên đây: không phải yêu cầu đóng dialog.
      if (event.target !== event.currentTarget) return;
      // Gọi consumer trước để họ veto bằng event.preventDefault() nếu muốn giữ dialog.
      consumer.onCancel?.(event);
      vetoedRef.current = event.defaultPrevented;
      // Ngăn browser tự đóng: mọi thay đổi open phải đi qua state.
      event.preventDefault();
      if (!vetoedRef.current) setOpen(false);
    },
    onSubmitCapture: (event) => {
      vetoedRef.current = false; // submit form method="dialog" là yêu cầu đóng chủ động
      consumer.onSubmitCapture?.(event);
    },
    onClose: (event) => {
      if (event.target !== event.currentTarget) return;
      consumer.onClose?.(event);
      // state đã đóng (close() do mình gọi) hoặc dialog đã mở lại: không còn gì để đồng bộ
      if (!open || event.currentTarget.open) return;
      if (!vetoedRef.current) setOpen(false);
      setResync((count) => count + 1); // state vẫn mở → effect sync mở lại dialog
    },
  };
  return { resync, handlers };
}

export function Dialog({ children, open, onOpenChange }: DialogProps) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const [hasDescription, setHasDescription] = React.useState(false);
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const isOpen = open ?? internalOpen;
  const titleId = React.useId();
  const descId = React.useId();

  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      if (open === undefined) setInternalOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [onOpenChange, open],
  );

  return (
    <DialogContext.Provider value={{ open: isOpen, setOpen, triggerRef, titleId, descId, hasDescription, setHasDescription }}>
      {children}
    </DialogContext.Provider>
  );
}

export function DialogTrigger({ children, className, onClick, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { setOpen, triggerRef } = useDialog();
  const ref = React.useCallback((node: HTMLElement | null) => {
    triggerRef.current = node;
  }, [triggerRef]);

  return (
    <button
      ref={ref}
      type="button"
      className={cn('min-h-[44px] min-w-[44px] inline-flex items-center justify-center', className)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) setOpen(true);
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export function DialogContent({ children, className, onCancel, onClose, onSubmitCapture, ...props }: React.DialogHTMLAttributes<HTMLDialogElement>) {
  const { open, titleId, descId, hasDescription } = useDialog();
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);
  const { resync, handlers } = useNativeDismiss({ onCancel, onClose, onSubmitCapture });

  // Thứ tự bắt buộc: showModal()/close() phải chạy TRƯỚC khi chuyển focus
  // (dialog đóng thì title không focus được; modal còn mở thì trigger đang inert).
  useNativeDialogSync(open, dialogRef, resync);
  useDialogFocus(open, dialogRef, resync);
  useFocusTrap(open, dialogRef);

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={hasDescription ? descId : undefined}
      {...handlers}
      className={cn(
        // `hidden open:flex`: không đè display:none của dialog đóng. Phần còn lại bỏ box mặc định của browser.
        'fixed inset-0 z-[var(--z-scrim)] hidden h-full max-h-none w-full max-w-none items-center justify-center bg-transparent p-4 open:flex',
        className,
      )}
      {...props}
    >
      <div className="bg-popover border border-border rounded-[var(--radius-2xl)] p-6 shadow-overlay w-full max-w-lg">
        {children}
      </div>
    </dialog>
  );
}

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1', className)} {...props} />;
}

export function DialogTitle({ className, tabIndex = -1, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  const { titleId } = useDialog();
  return <h2 id={titleId} tabIndex={tabIndex} className={cn('text-lg font-semibold', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  const { setHasDescription, descId } = useDialog();
  React.useEffect(() => {
    setHasDescription(true);
    return () => setHasDescription(false);
  }, [setHasDescription]);
  return <p id={descId} className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex justify-end gap-2', className)} {...props} />;
}

export function DialogClose({ children, className, onClick, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { setOpen } = useDialog();
  return (
    <button
      type="button"
      className={cn('min-h-[44px] min-w-[44px] inline-flex items-center justify-center', className)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) setOpen(false);
      }}
      {...props}
    >
      {children}
    </button>
  );
}
