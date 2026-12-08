import type { SolutionDTO } from '@aih/contracts';
import { apiEnvelope } from './api-client';

type Page = { data: SolutionDTO[]; pagination?: { totalPages?: number } };

const PAGE_SIZE = 100;
// Giới hạn cứng chống loop vô hạn nếu API luôn trả trang đầy (shape lỗi):
// 1000 trang × 100 = 100k bản ghi, vượt xa dữ liệu thực tế của sản phẩm.
const MAX_PAGES = 1000;

/**
 * API giới hạn pageSize=100 nên lặp tuần tự đến hết trang. `query` là query string không có `?`.
 * Không tin tuyệt đối `totalPages` (server có thể báo thiếu → cắt im lặng): vẫn đi tiếp khi
 * trang trả về đầy, chỉ dừng ở trang rỗng hoặc trang ngắn mà server không báo còn trang sau.
 */
export async function fetchAllSolutions(query = ''): Promise<SolutionDTO[]> {
  const solutions: SolutionDTO[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await apiEnvelope<Page>(`/api/solutions?${query ? `${query}&` : ''}pageSize=${PAGE_SIZE}&page=${page}`);
    const items = result.data;
    // Trang rỗng = đã hết dữ liệu thật; dừng để không lặp vô hạn.
    if (items.length === 0) break;
    solutions.push(...items);
    const reportedTotal = result.pagination?.totalPages;
    const hasMoreReported = typeof reportedTotal === 'number' && page < reportedTotal;
    // Trang ngắn là trang cuối, trừ khi server vẫn báo còn trang sau.
    if (items.length < PAGE_SIZE && !hasMoreReported) break;
  }
  return solutions;
}
