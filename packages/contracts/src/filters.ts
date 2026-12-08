import { z } from 'zod';
import { PaginationQuerySchema } from './envelope.ts';
import {
  TechTypeSchema,
  StatusSchema,
  FeasibilitySchema,
  ScaleTierSchema,
} from './enums.ts';

/**
 * Filter-search-sort-pagination query cho GET /api/solutions (API_SPEC §5).
 *
 * AND giữa các nhóm filter, OR giữa các giá trị trong cùng nhóm (domain/tags
 * được truyền dưới dạng chuỗi phân tách dấu phẩy, caller tự tách).
 * Không có tham số tagMode, không có includeArchived.
 */
export const SolutionFilterQuerySchema = PaginationQuerySchema.extend({
  domain: z.string().optional(),
  techType: TechTypeSchema.optional(),
  tags: z.string().optional(),
  status: StatusSchema.optional(),
  feasibility: FeasibilitySchema.optional(),
  scaleTier: ScaleTierSchema.optional(),
  shortlisted: z
    .preprocess((value) => {
      if (value === 'true') return true;
      if (value === 'false') return false;
      return value;
    }, z.boolean())
    .optional(),
  search: z.string().optional(),
  sort: z.enum(['newest', 'oldest', 'feasible_first']).optional(),
});

export type SolutionFilterQuery = z.infer<typeof SolutionFilterQuerySchema>;
