import { z } from 'zod';
import { FeasibilitySchema } from './enums.ts';

/**
 * Body của PATCH /api/solutions/:id/evaluation (API_SPEC §5), snake_case.
 * `strict` để field chưa hỗ trợ (vd `status`) bị từ chối thay vì âm thầm bỏ qua.
 */
export const EvaluationPatchSchema = z
  .object({
    feasibility: FeasibilitySchema.optional(),
    // Postgres không lưu được ký tự NUL: chặn ở contract thay vì để thành lỗi 500.
    internal_note: z
      .string()
      .max(10_000)
      .refine((value) => !value.includes('\u0000'), { message: 'Ghi chú chứa ký tự không hợp lệ' })
      .nullable()
      .optional(),
    is_shortlisted: z.boolean().optional(),
    is_liked: z.boolean().optional(),
    is_read: z.boolean().optional(),
  })
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Body phải có ít nhất một trường cần cập nhật',
  });

export type EvaluationPatch = z.infer<typeof EvaluationPatchSchema>;
