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

export function DialogContent({ children, className, onCancel, ...props }: React.DialogHTMLAttributes<HTMLDialogElement>) {
  const { open, setOpen, triggerRef, titleId, descId, hasDescription } = useDialog();
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);

  React.useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open, dialogRef]);

  // Focus title when dialog opens
  React.useEffect(() => {
    if (!open || !dialogRef.current) return;
    const title = dialogRef.current.querySelector<HTMLElement>(`#${titleId}`);
    title?.focus({ preventScroll: true });
  }, [open, titleId, dialogRef]);

  // Restore focus to trigger when dialog closes
  React.useEffect(() => {
    if (open || !triggerRef.current) return;
    triggerRef.current.focus?.({ preventScroll: true });
  }, [open, triggerRef]);

  // Focus trap + Esc
  React.useEffect(() => {
    if (!open || !dialogRef.current) return;
    const dialog = dialogRef.current;

    const focusable = dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      if (e.shiftKey) {
        if (!first) return;
        if (document.activeElement === first || document.activeElement === dialog) {
          e.preventDefault();
          last?.focus?.({ preventScroll: true });
        }
      } else {
        if (!last) return;
        if (document.activeElement === last) {
          e.preventDefault();
          first?.focus?.({ preventScroll: true });
        }
      }
    };

    dialog.addEventListener('keydown', handleKeyDown);
    return () => dialog.removeEventListener('keydown', handleKeyDown);
  }, [open, dialogRef, setOpen]);

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={hasDescription ? descId : undefined}
      onCancel={(event) => {
        // Ngăn browser tự đóng dialog khi Esc: mọi thay đổi open phải đi qua state,
        // nếu không controlled parent giữ open=true sẽ desync với dialog đã đóng.
        event.preventDefault();
        onCancel?.(event);
      }}
      className={cn(
        'fixed inset-0 z-[var(--z-scrim)] flex items-center justify-center p-4',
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
  const { descId, setHasDescription } = useDialog();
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
