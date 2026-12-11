import type { SolutionDTO } from '@aih/contracts';
import type { ReadScope } from '@/lib/library-query';

/**
 * Bài còn thuộc danh sách theo phạm vi Đã đọc, tính trên trạng thái hiệu lực (đã gồm thay đổi chưa tải lại).
 * Trang chủ (`false`) ẩn bài đã đọc, Đã đọc (`true`) ẩn bài chưa đọc; Đã thích và Shortlist (`undefined`) không ẩn.
 */
export function keepsInReadScope(solution: SolutionDTO, readScope: ReadScope): boolean {
  if (readScope === undefined) return true;
  return solution.isRead === (readScope === 'true');
}
