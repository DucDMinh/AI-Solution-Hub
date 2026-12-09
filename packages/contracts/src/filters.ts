import { z } from 'zod';
import { PaginationQuerySchema } from './envelope.ts';
import {
  TechTypeSchema,
  StatusSchema,
  FeasibilitySchema,
  ScaleTierSchema,
} from './enums.ts';

/** `a,b` → `['a','b']`; một phần tử lạ hoặc rỗng làm cả tham số không hợp lệ (400). */
function commaList<Item extends z.ZodTypeAny>(item: Item) {
  return z
    .string()
    .transform((value) => value.split(','))
    .pipe(z.array(item));
}

/**
 * Filter-search-sort-pagination query cho GET /api/solutions (API_SPEC §5).
 *
 * AND giữa các nhóm filter, OR giữa các giá trị trong cùng nhóm. Nhiều giá trị
 * được truyền dưới dạng chuỗi phân tách dấu phẩy: domain/tags giữ nguyên chuỗi
 * (caller tự tách), các nhóm enum được parse thành mảng.
 * Không có tham số tagMode, không có includeArchived.
 */
export const SolutionFilterQuerySchema = PaginationQuerySchema.extend({
  domain: z.string().optional(),
  techType: commaList(TechTypeSchema).optional(),
  tags: z.string().optional(),
  status: commaList(StatusSchema).optional(),
  feasibility: commaList(FeasibilitySchema).optional(),
  scaleTier: commaList(ScaleTierSchema).optional(),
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
