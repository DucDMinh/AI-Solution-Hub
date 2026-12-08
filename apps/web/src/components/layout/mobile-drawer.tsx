'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
  children: React.ReactNode;
}

/** Drawer dùng <dialog> modal: browser lo focus trap + inert nền; Esc và scrim đóng. */
export function MobileDrawer({ open, onClose, returnFocusRef, children }: MobileDrawerProps) {
  const ref = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const trigger = returnFocusRef.current;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      trigger?.focus();
    };
  }, [open, returnFocusRef]);

  return (
    <dialog
      ref={ref}
      id="sidebar"
      aria-label="Điều hướng"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Browser có thể tự đóng dù `cancel` bị chặn: state phải theo, nếu không body bị khoá cuộn.
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose(); // click scrim
      }}
      className="m-0 hidden h-dvh max-h-none w-[244px] max-w-[85vw] bg-surface p-0 open:block"
    >
      <div className="flex justify-end p-1">
        <Button size="icon" variant="ghost" aria-label="Đóng điều hướng" onClick={onClose}>
          <X aria-hidden="true" className="size-5" />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
