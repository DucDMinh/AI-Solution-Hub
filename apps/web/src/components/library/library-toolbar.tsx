'use client';

import * as React from 'react';
import { LayoutGrid, List } from 'lucide-react';
import { createPortal } from 'react-dom';
import { TopbarSearchSlot } from '../layout/topbar-search';
import { SearchBox } from './search-box';
import { SORT_OPTIONS, type LibraryView, type ReadScope, type Sort } from '@/lib/library-query';
import { cn } from '@/lib/utils';
import { LibrarySelect } from './library-select';

interface LibraryToolbarProps {
  search: string;
  /** Tổng số giải pháp theo bộ lọc hiện tại (`pagination.total`); `undefined` khi đang tải/lỗi. */
  total?: number;
  onSearch: (value: string) => void;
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

/**
 * Ô tìm kiếm (vào topbar nếu có chỗ) và tổng số giải pháp cho trình đọc màn hình. Số đếm không còn là chip nhìn thấy:
 * hàng lọc gộp thành một hàng theo mẫu (R-21).
 */
export function LibraryToolbar({ search, total, onSearch }: LibraryToolbarProps) {
  const searchSlot = React.useContext(TopbarSearchSlot);
  const searchBox = <SearchBox value={search} onSearch={onSearch} />;
  return (
    <>
      {searchSlot ? createPortal(searchBox, searchSlot) : <div className="mb-3 flex">{searchBox}</div>}
      <span aria-live="polite" className="sr-only">
        <b data-testid="library-total">{total === undefined ? '—' : total}</b> giải pháp
      </span>
    </>
  );
}

export function SortSelect({ sort, readScope, onSort }: { sort: Sort; readScope?: ReadScope; onSort: (value: Sort) => void }) {
  const sortOptions = sortOptionsFor(readScope);
  return (
    <LibrarySelect
      pill
      label="Sắp xếp"
      displayValue={sortOptions.find((option) => option.value === sort)?.label ?? sortOptions[0].label}
      options={sortOptions}
      selected={[sort]}
      onSelect={onSort}
      className="max-w-full"
    />
  );
}

/** Chọn dạng lưới hoặc danh sách; đứng cuối hàng lọc. */
export function ViewToggle({ view, onView }: { view: LibraryView; onView: (value: LibraryView) => void }) {
  return (
    <div role="group" aria-label="Kiểu hiển thị" className="ml-auto flex gap-1 rounded-[var(--radius-md)] border border-line bg-surface-soft p-1">
      {VIEWS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={view === value}
          onClick={() => onView(value)}
          className={cn('flex size-11 items-center justify-center rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-brand', view === value ? 'bg-brand text-white' : 'text-brand hover:bg-lav-2')}
        >
          <Icon aria-hidden="true" className="size-5" />
        </button>
      ))}
    </div>
  );
}
