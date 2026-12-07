import { z } from 'zod';

/**
 * Domain enum/value objects.
 *
 * Domain là giá trị động (mặc định tourism/fnb/heritage theo R-21),
 * vì schema chỉ ràng buộc chuỗi không rỗng — không khóa enum cố định
 * để cho phép thêm domain mới từ Sheet mà không phải thay code.
 */
export const DomainSchema = z.string().min(1);
export type Domain = z.infer<typeof DomainSchema>;
export const KNOWN_DOMAINS = ['tourism', 'fnb', 'heritage'] as const;

export const TechTypeSchema = z.enum(['hybrid', 'software']);
export type TechType = z.infer<typeof TechTypeSchema>;

export const StatusSchema = z.enum(['new', 'archive']);
export type Status = z.infer<typeof StatusSchema>;

export const FeasibilitySchema = z.enum(['pending', 'feasible', 'not_feasible']);
export type Feasibility = z.infer<typeof FeasibilitySchema>;

export const ScaleTierSchema = z.enum(['small', 'medium', 'large']);
export type ScaleTier = z.infer<typeof ScaleTierSchema>;

/**
 * Outbox state.
 * SPEC §13: enum kết thúc duy nhất là 'cancelled';
 * 'skipped' trong BRD chỉ là alias mô tả, không phải enum riêng.
 */
export const OutboxStateSchema = z.enum(['pending', 'completed', 'failed', 'cancelled']);
export type OutboxState = z.infer<typeof OutboxStateSchema>;

export const SyncStatusSchema = z.enum(['idle', 'running', 'success', 'failed']);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const ExportFormatSchema = z.enum(['pdf', 'html', 'md', 'excel']);
export type ExportFormat = z.infer<typeof ExportFormatSchema>;
