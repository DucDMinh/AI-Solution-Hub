import { z } from 'zod';
import {
  DomainSchema,
  TechTypeSchema,
  StatusSchema,
  FeasibilitySchema,
  ScaleTierSchema,
} from './enums.ts';

/**
 * Solution DTO — bản ghi giải pháp AI (theo R-09 schema nguồn A–W + R-17 trường nội bộ).
 * Tên trường dùng camelCase (khớp API contract), mapping sang cột DB snake_case
 * là mối quan tâm của packages/db (task 0.03+), không ở đây.
 */
export const SolutionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  domain: DomainSchema,
  techType: TechTypeSchema,
  status: StatusSchema,
  addedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'addedDate phải định dạng YYYY-MM-DD',
  }),
  deployYear: z.string().optional().nullable(),
  location: z.string().min(1),
  summary: z.string().min(1),
  hardware: z.string().optional(),
  software: z.string().min(1),
  reason: z.string().min(1),
  impact: z.string().min(1),
  metrics: z.string().optional(),
  sources: z.string().optional(),
  operationDetails: z.string().min(1),
  imageUrl: z.string().optional(),
  autoCoverUrl: z.string().optional(),
  videoUrl: z.string().optional(),
  tags: z.string().optional(),
  scaleTier: ScaleTierSchema.optional(),
  updatedAt: z.string().min(1),
  statusUpdatedAt: z.string().min(1),
  statusUpdatedBy: z.enum(['app', 'sheet']).optional(),
  statusVersion: z.number().int().min(1).default(1),
  sheetUpdatedAt: z.string().min(1).optional(),
  feasibility: FeasibilitySchema.default('pending'),
  internalNote: z.string().optional(),
  isShortlisted: z.boolean().default(false),
  isLiked: z.boolean().default(false),
  isRead: z.boolean().default(false),
  customTags: z.string().optional(),
  evaluatedAt: z.string().optional().nullable(),
  syncedAt: z.string().optional().nullable(),
  notifiedAt: z.string().optional().nullable(),
  isArchived: z.boolean().default(false),
}).refine(
  (data) => {
    // hardware là bắt buộc chỉ khi techType là hybrid (R-09 mục J).
    if (data.techType === 'hybrid') {
      return data.hardware != null && data.hardware.length > 0;
    }
    return true;
  },
  {
    message: 'hardware là bắt buộc khi techType là hybrid',
    path: ['hardware'],
  },
);

export type SolutionDTO = z.infer<typeof SolutionSchema>;
