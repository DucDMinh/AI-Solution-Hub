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

/** Kiểm tra `YYYY-MM-DD` là ngày lịch thật (loại 2026-02-31, 2026-13-01, 2026-12-00). */
function isRealCalendarDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Ngày lọc `YYYY-MM-DD` (CR-016): ngày lịch thật, chuỗi rỗng = không truyền,
 * sai định dạng/ngày không tồn tại → lỗi validation (route trả 400).
 */
function calendarDay() {
  return z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có định dạng YYYY-MM-DD.')
      .refine(isRealCalendarDate, 'Ngày không tồn tại.')
      .optional(),
  );
}

const optionalBooleanQuery = z.preprocess((value) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}, z.boolean()).optional();

export const ReadFilterQuerySchema = z.object({ read: optionalBooleanQuery });

/** `GET /api/tags`: các điều kiện chỉ thu hẹp số đếm. */
export const TagCountQuerySchema = ReadFilterQuerySchema.extend({
  home: z.literal('1').optional(),
  status: commaList(StatusSchema).optional(),
  shortlisted: optionalBooleanQuery,
  liked: optionalBooleanQuery,
});

/**
 * Filter-search-sort-pagination query cho GET /api/solutions (API_SPEC §5).
 *
 * Dùng AND giữa các nhóm và giữa các giá trị tags; các nhóm đa giá trị còn lại dùng OR.
 * Các giá trị phân tách bằng dấu phẩy: domain/tags giữ nguyên chuỗi (caller tự tách),
 * các nhóm enum được parse thành mảng.
 * Không có tham số tagMode, không có includeArchived.
 */
export const SolutionFilterQuerySchema = PaginationQuerySchema.merge(ReadFilterQuerySchema).extend({
  home: z.literal('1').optional(),
  domain: z.string().optional(),
  techType: commaList(TechTypeSchema).optional(),
  tags: z.string().optional(),
  status: commaList(StatusSchema).optional(),
  feasibility: commaList(FeasibilitySchema).optional(),
  scaleTier: commaList(ScaleTierSchema).optional(),
  shortlisted: optionalBooleanQuery,
  liked: optionalBooleanQuery,
  search: z.string().optional(),
  sort: z.enum(['newest', 'oldest', 'feasible_first']).optional(),
  updatedFrom: calendarDay(),
  updatedTo: calendarDay(),
});

export type SolutionFilterQuery = z.infer<typeof SolutionFilterQuerySchema>;
