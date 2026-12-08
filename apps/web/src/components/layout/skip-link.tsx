import * as React from 'react';

export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only z-[var(--z-skip)] rounded-[var(--radius-md)] bg-brand px-4 py-3 text-surface focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
    >
      Bỏ qua điều hướng
    </a>
  );
}
