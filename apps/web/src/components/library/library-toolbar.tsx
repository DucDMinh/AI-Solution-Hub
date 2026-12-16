'use client';

import * as React from 'react';
import { LayoutGrid, List, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { SORT_OPTIONS, type LibraryView, type ReadScope, type Sort } from '@/lib/library-query';
import { cn } from '@/lib/utils';
import { LibrarySelect } from './library-select';

/** Phím `/` focus ô tìm kiếm, trừ khi đang gõ ở control khác. */
function useSlashFocus(ref: React.RefObject<HTMLInputElement | null>) {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== '/' || target?.closest('input, textarea, select, [role="combobox"], [contenteditable]')) return;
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
      className="relative min-w-0 flex-1 basis-full sm:basis-60"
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
        className="pr-10 pl-9"
      />
      <kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 grid size-5 -translate-y-1/2 place-items-center rounded-[6px] border border-line bg-surface-muted text-xs text-ink-faint">
        /
      </kbd>
    </form>
  );
}

interface LibraryToolbarProps {
  search: string;
  sort: Sort;
  view: LibraryView;
  /** Phạm vi Đã đọc của URL; chỉ `'true'` đổi nhãn sắp xếp (CR-061). */
  readScope?: ReadScope;
  /** Tổng số giải pháp theo bộ lọc hiện tại (`pagination.total`); `undefined` khi đang tải/lỗi. */
  total?: number;
  onSearch: (value: string) => void;
  onSort: (value: Sort) => void;
  onView: (value: LibraryView) => void;
}

const VIEWS = [
  { value: 'grid', label: 'Xem dạng lưới', icon: LayoutGrid },
  { value: 'list', label: 'Xem dạng danh sách', icon: List },
] as const;

const READ_SORT_LABELS: Partial<Record<Sort, string>> = { newest: 'Đọc gần nhất', oldest: 'Đọc cũ nhất' };

/** Trong Đã đọc, Mới nhất/Cũ nhất là ngày đọc: cùng giá trị sort, chỉ đổi nhãn; mục khác giữ nguyên. */
function sortOptionsFor(readScope: ReadScope | undefined) {
  if (readScope !== 'true') return SORT_OPTIONS;
  return SORT_OPTIONS.map((option) => ({ ...option, label: READ_SORT_LABELS[option.value] ?? option.label }));
}

export function LibraryToolbar({ search, sort, view, readScope, total, onSearch, onSort, onView }: LibraryToolbarProps) {
  const sortOptions = sortOptionsFor(readScope);
  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
      <SearchBox value={search} onSearch={onSearch} />
      <span aria-live="polite" className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] bg-surface-sage px-3.5 text-sm whitespace-nowrap text-brand">
        <b data-testid="library-total" className="text-base font-extrabold tabular-nums sm:text-lg">{total === undefined ? '—' : total}</b>
        giải pháp
      </span>
      <LibrarySelect
        pill
        label="Sắp xếp"
        displayValue={sortOptions.find((option) => option.value === sort)?.label ?? sortOptions[0].label}
        options={sortOptions}
        selected={[sort]}
        onSelect={onSort}
        className="max-w-full"
      />
      <div role="group" aria-label="Kiểu hiển thị" className="ml-auto flex gap-1 sm:ml-0">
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
