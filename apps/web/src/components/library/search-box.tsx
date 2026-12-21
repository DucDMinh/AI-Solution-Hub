'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

/** Ctrl+K hoặc phím `/` ngoài vùng nhập đưa focus đến ô tìm kiếm. */
function useSearchShortcut(ref: React.RefObject<HTMLInputElement | null>) {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const command = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey);
      const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;
      const editing = target?.closest('input, textarea, select, [role="combobox"], [contenteditable]');
      // Hộp thoại modal đang mở (bảng xem nhanh dưới xl, hộp thoại khác) phủ lên trang: không đưa focus ra sau nền mờ.
      const modalOpen = document.querySelector('dialog[open], [aria-modal="true"]:not(dialog)') !== null;
      if (event.defaultPrevented || event.isComposing || modalOpen || (!command && (!slash || editing))) return;
      event.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ref]);
}

/** Debounce 300ms; Enter áp dụng ngay. */
export function SearchBox({ value, onSearch, live = true }: { value: string; onSearch: (value: string) => void; live?: boolean }) {
  const [text, setText] = React.useState(value);
  const ref = React.useRef<HTMLInputElement>(null);
  const timerRef = React.useRef<number | undefined>(undefined);
  const onSearchRef = React.useRef(onSearch);
  onSearchRef.current = onSearch;
  useSearchShortcut(ref);

  React.useEffect(() => setText(value), [value]);
  React.useEffect(() => {
    if (!live || text === value) return;
    timerRef.current = window.setTimeout(() => onSearchRef.current(text), 300);
    return () => window.clearTimeout(timerRef.current);
  }, [live, text, value]);

  return (
    <form
      role="search"
      className="relative min-w-0 flex-1 basis-full sm:basis-60"
      onSubmit={(event) => {
        event.preventDefault();
        window.clearTimeout(timerRef.current);
        onSearch(text);
      }}
    >
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
      <Input
        ref={ref}
        type="search"
        aria-label="Tìm giải pháp"
        placeholder="Tìm theo tên, địa điểm, phần cứng..."
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="rounded-xl bg-surface-soft pl-9 text-ellipsis lg:pr-20"
      />
      <kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 hidden h-5 -translate-y-1/2 place-items-center rounded-md bg-[var(--lav-2)] px-1.5 text-xs text-ink-soft lg:grid">
        Ctrl + K
      </kbd>
    </form>
  );
}
