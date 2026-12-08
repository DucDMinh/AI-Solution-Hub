'use client';

import * as React from 'react';
import { LayoutGrid, List, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { SORT_OPTIONS, type LibraryView, type Sort } from '@/lib/library-query';
import { cn } from '@/lib/utils';

/** Phím `/` focus ô tìm kiếm, trừ khi đang gõ ở control khác. */
function useSlashFocus(ref: React.RefObject<HTMLInputElement | null>) {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== '/' || target?.closest('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ref]);
}

/** Debounce 300ms; Enter áp dụng ngay. */
function SearchBox({ value, onSearch }: { value: string; onSearch: (value: string) => void }) {
  const [text, setText] = React.useState(value);
  const ref = React.useRef<HTMLInputElement>(null);
  const onSearchRef = React.useRef(onSearch);
  onSearchRef.current = onSearch;
  useSlashFocus(ref);

  React.useEffect(() => setText(value), [value]);
  React.useEffect(() => {
    if (text === value) return;
    const timer = window.setTimeout(() => onSearchRef.current(text), 300);
    return () => window.clearTimeout(timer);
  }, [text, value]);

  return (
    <form
      role="search"
      className="relative min-w-0 flex-1 basis-60"
      onSubmit={(event) => {
        event.preventDefault();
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
        className="pl-9"
      />
    </form>
  );
}

interface LibraryToolbarProps {
  search: string;
  sort: Sort;
  view: LibraryView;
  onSearch: (value: string) => void;
  onSort: (value: Sort) => void;
  onView: (value: LibraryView) => void;
}

const VIEWS = [
  { value: 'grid', label: 'Xem dạng lưới', icon: LayoutGrid },
  { value: 'list', label: 'Xem dạng danh sách', icon: List },
] as const;

export function LibraryToolbar({ search, sort, view, onSearch, onSort, onView }: LibraryToolbarProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <SearchBox value={search} onSearch={onSearch} />
      <select
        aria-label="Sắp xếp"
        value={sort}
        onChange={(event) => onSort(event.target.value as Sort)}
        className="min-h-11 rounded-[var(--radius-md)] border border-input bg-surface px-3 text-base sm:text-sm"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <div role="group" aria-label="Kiểu hiển thị" className="flex gap-1">
        {VIEWS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-label={label}
            aria-pressed={view === value}
            onClick={() => onView(value)}
            className={cn('flex size-11 items-center justify-center rounded-[var(--radius-md)] border', view === value ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface')}
          >
            <Icon aria-hidden="true" className="size-5" />
          </button>
        ))}
      </div>
    </div>
  );
}
