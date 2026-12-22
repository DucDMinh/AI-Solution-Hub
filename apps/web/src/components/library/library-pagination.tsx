import * as React from 'react';
import { Button } from '@/components/ui/button';
import { PAGE_SIZE_OPTIONS } from '@/lib/library-query';
import { LibrarySelect } from './library-select';

const SIZE_OPTIONS = PAGE_SIZE_OPTIONS.map((size) => ({ value: String(size), label: String(size) }));

interface LibraryPaginationProps {
  page: number;
  total: number;
  totalPages: number;
  pageSize: number;
  loading?: boolean;
  onChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

/**
 * Trước/Sau + dòng "Trang X/Y" (không liệt kê từng số trang) + chọn số bài/trang (CR-029, CR-042).
 * Chỉ ẩn khi không có giải pháp nào (tổng 0); một trang vẫn hiện với hai nút disabled.
 */
export function LibraryPagination({
  page, total, totalPages, pageSize, loading = false, onChange, onPageSizeChange,
}: LibraryPaginationProps) {
  if (total === 0) return null;
  const size = String(pageSize);
  return (
    // Dưới sm: lưới 3 cột để Trước/Trang/Sau chung một hàng; ô số bài/trang tự chiếm hàng dưới.
    // Từ sm: contents + flex để trả lại bố cục cũ (nav flex, nhóm giữa flex).
    <nav aria-label="Phân trang"
      className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:flex sm:flex-wrap sm:justify-between">
      <Button variant="outline" disabled={loading || page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước">
        Trước
      </Button>
      <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-3">
        <p aria-live="polite" className="justify-self-center text-sm text-ink-muted tabular-nums">
          Trang {page}/{totalPages}
        </p>
        <div className="col-span-3 flex min-h-11 items-center justify-center gap-2 text-sm text-ink-muted sm:justify-start">
          <span>Số bài/trang</span>
          <LibrarySelect label="Số bài/trang" displayValue={size} options={SIZE_OPTIONS} selected={[size]}
            onSelect={(value) => onPageSizeChange(Number(value))} className="w-24 tabular-nums" />
        </div>
      </div>
      <Button
        variant="outline"
        disabled={loading || page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Trang sau"
        className="col-start-3 row-start-1"
      >
        Sau
      </Button>
    </nav>
  );
}
