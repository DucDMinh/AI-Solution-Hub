import type { SolutionDTO } from '@aih/contracts';
import { apiEnvelope } from './api-client';

type Page = { data: SolutionDTO[]; pagination: { totalPages: number } };

/** API giới hạn pageSize=100 nên lặp tuần tự đến hết trang. `query` là query string không có `?`. */
export async function fetchAllSolutions(query = ''): Promise<SolutionDTO[]> {
  const solutions: SolutionDTO[] = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const result = await apiEnvelope<Page>(`/api/solutions?${query ? `${query}&` : ''}pageSize=100&page=${page}`);
    solutions.push(...result.data);
    totalPages = result.pagination.totalPages;
  }
  return solutions;
}
