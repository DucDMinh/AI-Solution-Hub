import type { SolutionDTO } from '@aih/contracts';

/** R-23/R-32: không xét `status` — bài `status=archive` vẫn được đưa vào Portfolio. */
export function isPortfolioEligible(solution: Pick<SolutionDTO, 'feasibility' | 'isArchived'>): boolean {
  return solution.feasibility === 'feasible' && !solution.isArchived;
}
