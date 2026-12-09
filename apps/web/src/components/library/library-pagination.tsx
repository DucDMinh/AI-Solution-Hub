import * as React from 'react';
import { Button } from '@/components/ui/button';
import { PAGE_SIZE_OPTIONS } from '@/lib/library-query';

interface LibraryPaginationProps {
  page: number;
  total: number;
  totalPages: number;
  pageSize: number;
  onChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

/**
 * Trước/Sau + dòng "Trang X/Y" (không liệt kê từng số trang) + chọn số bài/trang 5–10 (CR-029).
 * Chỉ ẩn khi không có giải pháp nào (tổng 0); một trang vẫn hiện với hai nút disabled.
 */
export function LibraryPagination({
  page, total, totalPages, pageSize, onChange, onPageSizeChange,
}: LibraryPaginationProps) {
  if (total === 0) return null;
  return (
    <nav aria-label="Phân trang" className="mt-2 flex flex-wrap items-center justify-between gap-3">
      <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước">
        Trước
      </Button>
      <div className="flex flex-wrap items-center gap-3">
        <p aria-live="polite" className="text-sm text-ink-muted tabular-nums">
          Trang {page}/{totalPages}
        </p>
        <label
          htmlFor="library-page-size"
          className="flex min-h-11 items-center gap-2 text-sm text-ink-muted"
        >
          Số bài/trang
          <select
            id="library-page-size"
            aria-label="Số bài/trang"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="min-h-11 rounded-[var(--radius-md)] border border-input bg-surface px-2 text-base text-ink shadow-xs tabular-nums"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Button
        variant="outline"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Trang sau"
      >
        Sau
      </Button>
    </nav>
  );
}
