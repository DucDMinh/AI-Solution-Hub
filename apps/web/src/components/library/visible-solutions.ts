import type { SolutionDTO } from '@aih/contracts';
import { libraryReadScope, selectedFilterValues, type LibraryQuery } from '@/lib/library-query';

/**
 * Bài còn thuộc danh sách đang xem, tính trên trạng thái hiệu lực (đã gồm thay đổi chưa tải lại).
 * Mỗi điều kiện của query đều phải khớp: phạm vi Đã đọc, cờ Đã thích, cờ Danh sách rút gọn, và Khả thi nếu có chọn.
 * Viết theo query (không theo mục) để nhiều cờ cùng lúc vẫn đúng (CR-057).
 */
export function keepsInLibraryView(solution: SolutionDTO, query: LibraryQuery): boolean {
  const readScope = libraryReadScope(query);
  if (readScope !== undefined && solution.isRead !== (readScope === 'true')) return false;
  if (query.liked && !solution.isLiked) return false;
  if (query.shortlisted && !solution.isShortlisted) return false;
  const feasibility = selectedFilterValues(query, 'feasibility');
  return feasibility.length === 0 || feasibility.includes(solution.feasibility);
}
