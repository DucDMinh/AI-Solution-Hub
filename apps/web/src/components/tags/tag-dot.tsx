import * as React from 'react';
import { cn } from '@/lib/utils';

interface TagDotProps {
  color?: string | null;
  /** Ô vuông cho bảng Quản lý thẻ; mặc định là chấm tròn cạnh tên trong badge. */
  swatch?: boolean;
  className?: string;
}

/**
 * Chấm màu của thẻ. Không có màu thì không render gì, để thẻ chưa gán màu trông như trước.
 * Ẩn khỏi accessibility tree: tên thẻ đã đủ nghĩa, màu chỉ là gợi ý thị giác.
 */
export function TagDot({ color, swatch = false, className }: TagDotProps) {
  if (!color) return null;
  return (
    <span
      aria-hidden="true"
      className={cn('shrink-0 border border-line', swatch ? 'size-3 rounded-sm' : 'size-2 rounded-full', className)}
      style={{ backgroundColor: color }}
    />
  );
}
