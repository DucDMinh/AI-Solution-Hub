'use client';

import * as React from 'react';

const ToastContext = React.createContext<(message: string) => void>(() => undefined);

export function useToast(): (message: string) => void {
  return React.useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = React.useState<{ id: number; text: string } | null>(null);
  const show = React.useCallback((text: string) => setMessage({ id: Date.now(), text }), []);

  React.useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-[var(--z-toast)]">
        {message ? (
          <p className="rounded-[var(--radius-lg)] bg-brand-deep px-4 py-3 text-sm text-surface shadow-lg">{message.text}</p>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
