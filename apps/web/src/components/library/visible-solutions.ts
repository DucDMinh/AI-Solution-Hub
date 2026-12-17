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

/** Bài của trang đang xem đã áp thay đổi chưa lưu và còn thuộc danh sách; dùng chung cho lưới, danh sách và xem nhanh. */
export function visibleSolutions(
  page: { data: SolutionDTO[]; fetchedBefore: number } | undefined,
  withEdits: (solution: SolutionDTO, fetchedBefore: number) => SolutionDTO,
  query: LibraryQuery,
): SolutionDTO[] {
  if (!page) return [];
  return page.data
    .map((solution) => withEdits(solution, page.fetchedBefore))
    .filter((solution) => keepsInLibraryView(solution, query));
}
