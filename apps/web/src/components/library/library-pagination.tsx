import * as React from 'react';
import { Button } from '@/components/ui/button';

interface LibraryPaginationProps {
  page: number;
  total: number;
  totalPages: number;
  onChange: (page: number) => void;
}

/**
 * Trước/Sau + dòng "Trang X/Y" (không liệt kê từng số trang — CR-021).
 * Chỉ ẩn khi không có giải pháp nào (tổng 0); một trang vẫn hiện với hai nút disabled.
 */
export function LibraryPagination({ page, total, totalPages, onChange }: LibraryPaginationProps) {
  if (total === 0) return null;
  return (
    <nav aria-label="Phân trang" className="mt-2 flex flex-wrap items-center justify-between gap-3">
      <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước">
        Trước
      </Button>
      <p aria-live="polite" className="text-sm text-ink-muted tabular-nums">
        Trang {page}/{totalPages}
      </p>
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
